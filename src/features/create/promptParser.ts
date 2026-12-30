import type {
  ColorFamilyId,
  CreateGarmentDetails,
  CreateGarmentType,
  FabricItem,
  FabricMaterialType,
} from '@/features/platform/types';
import { findGarmentStyleByPrompt } from './garmentCatalog';
import {
  applyConstructiveElement,
  parseConstructiveElementsFromPrompt,
} from './constructiveElements';

export interface ParsedPromptResult {
  garmentType?: CreateGarmentType;
  colorFamily?: ColorFamilyId;
  materialType?: FabricMaterialType;
  detailsPatch: Partial<CreateGarmentDetails>;
  summary: string;
  styleNotes: string[];
}

export const DEFAULT_GARMENT_DETAILS: Record<CreateGarmentType, CreateGarmentDetails> = {
  tshirt: {
    pockets: 'none', buttons: 'none', zipper: 'none', collar: 'crew',
    sleeves: 'short', cuffs: 'none', hood: false, length: 'regular', fit: 'relaxed',
    printText: '', pattern: 'solid',
  },
  hoodie: {
    pockets: 'kangaroo', buttons: 'none', zipper: 'none', collar: 'hood',
    sleeves: 'dropped', cuffs: 'ribbed', hood: true, length: 'regular', fit: 'oversized',
    printText: '', pattern: 'solid',
  },
  shirt: {
    pockets: 'patch', buttons: 'minimal', zipper: 'none', collar: 'classic',
    sleeves: 'long', cuffs: 'buttoned', hood: false, length: 'regular', fit: 'relaxed',
    printText: '', pattern: 'solid',
  },
  trousers: {
    pockets: 'welt', buttons: 'minimal', zipper: 'hidden_side', collar: 'crew',
    sleeves: 'sleeveless', cuffs: 'none', hood: false, length: 'regular', fit: 'relaxed',
    printText: '', pattern: 'solid',
  },
  jeans: {
    pockets: 'patch', buttons: 'metal', zipper: 'front_full', collar: 'crew',
    sleeves: 'sleeveless', cuffs: 'raw', hood: false, length: 'regular', fit: 'regular',
    printText: '', pattern: 'solid',
  },
  skirt: {
    pockets: 'none', buttons: 'none', zipper: 'hidden_side', collar: 'crew',
    sleeves: 'sleeveless', cuffs: 'none', hood: false, length: 'midi', fit: 'regular',
    printText: '', pattern: 'solid',
  },
  dress: {
    pockets: 'none', buttons: 'concealed', zipper: 'hidden_side', collar: 'v_neck',
    sleeves: 'short', cuffs: 'none', hood: false, length: 'midi', fit: 'regular',
    printText: '', pattern: 'solid',
  },
  jacket: {
    pockets: 'cargo', buttons: 'metal', zipper: 'front_full', collar: 'stand',
    sleeves: 'long', cuffs: 'buttoned', hood: false, length: 'regular', fit: 'relaxed',
    printText: '', pattern: 'solid',
  },
  coat: {
    pockets: 'welt', buttons: 'horn', zipper: 'none', collar: 'lapel',
    sleeves: 'long', cuffs: 'buttoned', hood: false, length: 'elongated', fit: 'oversized',
    printText: '', pattern: 'solid',
  },
};

export function interpretDesignPrompt(
  prompt: string,
  currentGarment: CreateGarmentType,
  currentDetails?: Partial<CreateGarmentDetails>,
): ParsedPromptResult {
  const q = prompt.toLowerCase();
  const patch: Partial<CreateGarmentDetails> = {};
  const notes: string[] = [];

  // 1. Match against the full 17-category / 468-style master garment catalog first (EN / RU / KZ)
  const matchedStyle = findGarmentStyleByPrompt(prompt);
  let garmentType: CreateGarmentType | undefined;
  let isSweater = false;

  if (matchedStyle) {
    garmentType = matchedStyle.baseType;
    Object.assign(patch, matchedStyle.detailsPatch);
    notes.push(`Фасон: ${matchedStyle.ru} (${matchedStyle.en})`);
  }

  if (!garmentType) {
    if (/(пальто|тренч|шуб|дафлкот|пончо|кимоно|coat|overcoat|trench|parka|peacoat|kimono|poncho)/i.test(q)) garmentType = 'coat';
    else if (/(куртк|накидк|джинсовк|косух|ветровк|бомбер|пуховик|дубл[её]нк|жакет|пиджак|блейзер|смокинг|кардиган|жилет|камзол|болеро|jacket|blazer|bomber|puffer|cardigan|vest|shacket|anorak)/i.test(q)) garmentType = 'jacket';
    else if (/(свитер|джемпер|пуловер|кофт|водолазк|шраг|sweater|jumper|pullover|knitwear|turtleneck|shrug)/i.test(q)) {
      garmentType = 'hoodie';
      isSweater = true;
    }
    else if (/(худи|свитшот|толстовк|зипк|hoodie|sweatshirt)/i.test(q)) garmentType = 'hoodie';
    else if (/(рубашк|сорочк|блузк|туник|курта|shirt|blouse|tunic|kurta)/i.test(q)) garmentType = 'shirt';
    else if (/(комбинезон|ромпер|плейсьют|кэтсьют|юнитард|полукомбинезон|jumpsuit|romper|playsuit|catsuit|unitard|overalls|boiler\s*suit)/i.test(q)) {
      garmentType = /(деним|джинс|denim)/i.test(q) ? 'jeans' : 'trousers';
      if (!patch.garmentForm) {
        patch.garmentForm = /(ромпер|плейсьют|romper|playsuit)/i.test(q)
          ? 'romper'
          : /(полукомбинезон|overalls)/i.test(q)
            ? 'overalls'
            : /(кэтсьют|юнитард|catsuit|unitard)/i.test(q)
              ? 'catsuit'
              : 'jumpsuit';
      }
    }
    else if (/(юбк[а-яё]*[\s-]*шорт|шорт[а-яё]*[\s-]*юбк|шотр[а-яё]*[\s-]*юбк|юбк[а-яё]*[\s-]*шотр|skort)/i.test(q)) {
      garmentType = 'skirt';
      patch.skirtSilhouette = 'skort';
      patch.styleName = 'Wrap skort';
      patch.length = 'cropped';
      if (!patch.fit) patch.fit = 'regular';
      notes.push('Фасон: юбка-шорты (сзади прямые шорты, спереди прямая запашная панель)');
    }
    else if (/(шорт|шотр|бермуд|велосипедк|shorts|bermuda|biker\s*short|cycling\s*short)/i.test(q)) {
      garmentType = /(деним|джинс|denim)/i.test(q) ? 'jeans' : 'trousers';
      if (!patch.garmentForm) {
        patch.garmentForm = /(бермуд|bermuda)/i.test(q)
          ? 'bermuda'
          : /(велосипедк|biker|cycling)/i.test(q)
            ? 'biker_shorts'
            : /(микро|micro)/i.test(q)
              ? 'micro_shorts'
              : 'shorts';
      }
    }
    else if (/(купальник|боди|корсет|бюстье|футболк|майк|топик|кроп-?топ|лонгслив|бра|рашгард|t-?shirt|tee|tank\s*top|corset|bustier|bodysuit|swimsuit|camisole|bandeau|tube\s*top|sports\s*bra|rash\s*guard)/i.test(q)) {
      garmentType = 'tshirt';
      if (!patch.garmentForm) {
        if (/(купальник|swimsuit)/i.test(q)) patch.garmentForm = 'swimsuit';
        else if (/(боди|bodysuit)/i.test(q)) patch.garmentForm = 'bodysuit';
        else if (/(корсет|corset)/i.test(q)) patch.garmentForm = 'corset';
        else if (/(бюстье|bustier)/i.test(q)) patch.garmentForm = 'bustier';
        else if (/(спортивн\w*\s+бра|sports\s*bra)/i.test(q)) patch.garmentForm = 'sports_bra';
      }
    }
    else if (/(джинс|jeans)/i.test(q)) garmentType = 'jeans';
    else if (/(брюк|штан|леггинс|лосин|кюлот|джоггер|палаццо|шаровар|trouser|pant|legging|jogger|culotte|palazzo)/i.test(q)) {
      garmentType = 'trousers';
      if (/(леггинс|лосин|legging)/i.test(q) && !patch.garmentForm) patch.garmentForm = 'leggings';
    }
    else if (/(юбк|килт|парео|саронг|skirt|skort|kilt|sarong)/i.test(q)) garmentType = 'skirt';
    else if (/(плат[ье]|сарафан|абай|абая|кафтан|шапан|ханбок|ципао|чонсам|сари|дирндль|dress|gown|sundress|abaya|kaftan|caftan|hanbok|qipao|cheongsam|sari|dirndl)/i.test(q)) garmentType = 'dress';
  }
  if (/(свитер|джемпер|пуловер|кофт|водолазк|sweater|jumper|pullover|turtleneck)/i.test(q) && garmentType === 'hoodie') {
    isSweater = true;
  }

  // Strip hardware color adjectives (e.g. "с золотыми пуговицами") so they don't hijack the garment's base fabric color
  const colorQuery = q.replace(
    /(?:золот[а-яё]*|серебр[а-яё]*|металл[а-яё]*|бронз[а-яё]*|gold|silver)\s+(?:пуговиц[а-яё]*|пуговк[а-яё]*|кнопк[а-яё]*|молн[а-яё]*|фурнитур[а-яё]*|button[s]?|zipper[s]?)/gi,
    ' ',
  );

  let colorFamily: ColorFamilyId | undefined;
  if (/(фиолет|пурпур|аметист|слив|лаванд|сирен|purple|violet|plum|lavender|lilac)/i.test(colorQuery)) {
    colorFamily = 'purple';
    notes.push('Палитра: фиолетовые и пурпурные оттенки');
  } else if (/(розов|пудр|фукси|малин|pink|rose|blush|fuchsia)/i.test(colorQuery)) {
    colorFamily = 'pink';
    notes.push('Палитра: розовый и пудровый');
  } else if (/(красн|рубин|(?:^|[^а-яё])ал(?:ый|ая|ое|ые|ого|ой|ым|ых)(?=$|[^а-яё])|red|crimson|scarlet)/i.test(colorQuery)) {
    colorFamily = 'red';
    notes.push('Палитра: насыщенный красный');
  } else if (/(б[оа]рд[оа]?в|б[оа]рдо|винн|вишн|марсал|burgundy|wine|maroon)/i.test(colorQuery)) {
    colorFamily = 'burgundy';
    notes.push('Палитра: бордовый');
  } else if (/(терракот|оранж|рыж|коралл|terracotta|orange|rust|coral)/i.test(colorQuery)) {
    colorFamily = 'terracotta';
    notes.push('Палитра: терракота и тёплый оранжевый');
  } else if (/(т[её]м[нр]о[\s-]*син|т[её]мно[\s-]*голуб|н[еэ]йви|navy|dark[\s-]*blue|midnight)/i.test(colorQuery)) {
    colorFamily = 'navy';
    notes.push('Палитра: глубокий тёмно-синий (navy)');
  } else if (/(голуб|небесн|бирюз|sky|cyan|azure)/i.test(colorQuery)) {
    colorFamily = 'sky';
    notes.push('Палитра: голубой и небесный');
  } else if (/(мят|шалфе|фисташк|mint|sage)/i.test(colorQuery)) {
    colorFamily = 'mint';
    notes.push('Палитра: мятный и шалфей');
  } else if (/(ч[её]рн|графит|обсидиан|black|charcoal)/i.test(colorQuery)) {
    colorFamily = 'black';
    notes.push('Палитра: глубокий чёрный / графит');
  } else if (/(молоч|(?:^|[^а-яё])бел(?:ый|ая|ое|ые|ого|ой|ым|ых|оснеж)|айвори|сливоч|milk|ivory|white)/i.test(colorQuery)) {
    colorFamily = 'milk';
    notes.push('Палитра: молочный и белый');
  } else if (/((?:^|[^а-яё])сер(?:ый|ая|ое|ые|ого|ой|ым|ых|о-)|стальн|меланж|gr[ae]y)/i.test(colorQuery)) {
    colorFamily = 'gray';
    notes.push('Палитра: сдержанный серый');
  } else if (/(син|индиго|blue|indigo)/i.test(colorQuery)) {
    colorFamily = 'blue';
    notes.push('Палитра: синий и индиго');
  } else if (/(беж|песоч|крем|beige|sand)/i.test(colorQuery)) {
    colorFamily = 'beige';
    notes.push('Палитра: бежевый и песочный');
  } else if (/(изумруд|зел[её]н|олив|хаки|emerald|green|olive)/i.test(colorQuery)) {
    colorFamily = 'emerald';
    notes.push('Палитра: изумрудный и оливковый');
  } else if (/(коричнев|шоколад|кофе|какао|brown|chocolate|espresso|camel)/i.test(colorQuery)) {
    colorFamily = 'brown';
    notes.push('Палитра: коричневый и шоколадный');
  } else if (/(ж[её]лт|горчич|лимон|золот|yellow|mustard|gold)/i.test(colorQuery)) {
    colorFamily = 'yellow';
    notes.push('Палитра: жёлтый и горчичный');
  }

  let materialType: FabricMaterialType | undefined;
  if (/(кашемир|cashmere)/i.test(q)) materialType = 'Кашемир';
  else if (/(вельвет|бархат|velvet|corduroy)/i.test(q)) materialType = 'Вельвет';
  else if (/(эко-?кож|кожан|кожа|leather)/i.test(q)) materialType = 'Эко-кожа';
  else if (/(твид|букле|tweed|boucle)/i.test(q)) materialType = 'Твид';
  else if (/(ш[её]лк|атлас|сатин|silk|satin)/i.test(q)) materialType = 'Шёлк';
  else if (/(шерст|фланел|драп|wool)/i.test(q)) materialType = 'Шерсть';
  else if (/(деним|джинс|denim)/i.test(q)) materialType = 'Деним';
  else if (/((?:^|[^а-яё])(?:л[её]н|льна|льну|льном|льне)(?=$|[^а-яё])|льнян|linen)/i.test(q)) materialType = 'Лён';
  else if (/(полиэстер|техно|мембран|водоотталк|poly)/i.test(q)) materialType = 'Полиэстер';
  else if (/(хлоп|футер|трикотаж|cotton|fleece)/i.test(q)) materialType = 'Хлопок';
  if (materialType) notes.push(`Рекомендуемый материал: ${materialType}`);

  // Apply matched catalog defaults when the user didn't specify an explicit material or color
  if (matchedStyle) {
    if (!materialType && matchedStyle.materialHint) {
      materialType = matchedStyle.materialHint;
    }
    if (!colorFamily && matchedStyle.colorHint) {
      colorFamily = matchedStyle.colorHint;
    }
  }

  // If the user asked for jeans OR denim jacket/garment without specifying another color, default to real blue/indigo denim!
  if (garmentType === 'jeans' || materialType === 'Деним') {
    if (!materialType) {
      materialType = 'Деним';
      notes.push('Материал: плотный деним');
    }
    if (!colorFamily) {
      colorFamily = 'blue';
      notes.push('Оттенок денима: классический синий индиго');
    }
  }

  // Waist rise (5 levels: ultra_low / low / mid / high / ultra_high) & "закрыть живот"
  if (/(закр[оы][йть]+[\s-]*живот|прикр[оы][йть]+[\s-]*живот|не[\s-]*оголя[\w]*[\s-]*живот|cover[\s-]*belly|cover[\s-]*stomach)/i.test(q)) {
    const targetG = garmentType ?? currentGarment;
    if (targetG === 'jeans' || targetG === 'trousers' || targetG === 'skirt') {
      patch.waistRise = 'high';
      notes.push('Посадка пояса: высокая (закрывает живот)');
    } else {
      patch.length = 'regular';
      patch.lengthAdjustCm = 6;
      notes.push('Длина: удлинённая (полностью закрывает живот)');
    }
  } else if (/(ультра[\s-]*низк|супер[\s-]*низк|ultra[\s-]*low[\s-]*rise)/i.test(q)) {
    patch.waistRise = 'ultra_low';
    notes.push('Посадка пояса: ультранизкая');
  } else if (/(ультра[\s-]*высок|супер[\s-]*высок|ultra[\s-]*high[\s-]*rise)/i.test(q)) {
    patch.waistRise = 'ultra_high';
    notes.push('Посадка пояса: ультравысокая');
  } else if (/(низк[а-яё]*[\s-]*посад|занижен|на[\s-]*б[её]др|low[\s-]*rise|low[\s-]*waist)/i.test(q)) {
    patch.waistRise = 'low';
    notes.push('Посадка пояса: низкая (на бёдрах)');
  } else if (/(высок[а-яё]*[\s-]*посад|завышен|high[\s-]*rise|high[\s-]*waist)/i.test(q)) {
    patch.waistRise = 'high';
    notes.push('Посадка пояса: высокая (завышенная талия)');
  } else if (/(средн[а-яё]*[\s-]*посад|mid[\s-]*rise)/i.test(q)) {
    patch.waistRise = 'mid';
    notes.push('Посадка пояса: средняя');
  }

  // Leg silhouette for jeans & trousers (all 20 silhouettes + explicit straight for combinatorial prompts!)
  if (/(колокол|bell[\s-]*bottom)/i.test(q)) {
    patch.legStyle = 'bell_bottom';
    notes.push('Крой штанин: клёш-колокол (bell-bottom)');
  } else if (/(кик[\s-]*фл[еэ]р|kick[\s-]*flare)/i.test(q)) {
    patch.legStyle = 'kick_flare';
    notes.push('Крой штанин: укороченный клёш (kick-flare)');
  } else if (/(буткат|bootcut)/i.test(q)) {
    patch.legStyle = 'bootcut';
    notes.push('Крой штанин: буткат (bootcut)');
  } else if (/(кл[её]ш|раскл[её]ш|flare)/i.test(q)) {
    patch.legStyle = 'flare';
    notes.push('Крой штанин: клёш от колена (flare)');
  } else if (/(баррел|бочк|бочонк|подков|barrel|horseshoe)/i.test(q)) {
    patch.legStyle = 'barrel';
    notes.push('Крой штанин: бочки / barrel');
  } else if (/(баллон|слоучи|шаровар|алладин|balloon|slouchy|harem)/i.test(q)) {
    patch.legStyle = 'balloon';
    notes.push('Крой штанин: баллон / объёмные');
  } else if (/(парашют|parachute)/i.test(q)) {
    patch.legStyle = 'parachute';
    notes.push('Крой штанин: парашюты');
  } else if (/(джоггер|jogger)/i.test(q)) {
    patch.legStyle = 'jogger';
    notes.push('Крой штанин: джоггеры на манжете');
  } else if (/(кюлот|гаучо|culotte|gaucho)/i.test(q)) {
    patch.legStyle = 'culotte';
    notes.push('Крой штанин: кюлоты');
  } else if (/(капри|capri)/i.test(q)) {
    patch.legStyle = 'capri';
    notes.push('Крой штанин: капри');
  } else if (/(супер[\s-]*скинни|super[\s-]*skinny)/i.test(q)) {
    patch.legStyle = 'super_skinny';
    notes.push('Крой штанин: супер-скинни');
  } else if (/(скинни|skinny|в[\s-]*обтяжк|обтягивающ)/i.test(q)) {
    patch.legStyle = 'skinny';
    notes.push('Крой штанин: скинни (облегающие)');
  } else if (/(заужен|сигарет|мом[\s-]*джинс|момс|tapered|cigarette|mom\s+jeans)/i.test(q)) {
    patch.legStyle = 'tapered';
    notes.push('Крой штанин: зауженные (tapered)');
  } else if (/(супер[\s-]*багги|сверхширок|extra[\s-]*wide|super[\s-]*baggy)/i.test(q)) {
    patch.legStyle = 'extra_wide';
    notes.push('Крой штанин: сверхширокие (extra wide)');
  } else if (/(багги|бэгги|baggy)/i.test(q)) {
    patch.legStyle = 'baggy';
    notes.push('Крой штанин: багги');
  } else if (/(труб|палаццо|palazzo|wide[\s-]*leg|широк[а-яё]*[\s-]*(джинс|брюк|штан))/i.test(q)) {
    patch.legStyle = 'wide';
    notes.push('Крой штанин: широкие / палаццо');
  } else if (/(прям[а-яё]*[\s-]*(?:джинс|брюк|штан|кро[яй])|straight(?:[\s-]*leg)?)/i.test(q)) {
    patch.legStyle = 'straight';
    notes.push('Крой штанин: прямые (straight)');
  }

  if (/(юбк[а-яё]*[\s-]*шорт|шорт[а-яё]*[\s-]*юбк|шотр[а-яё]*[\s-]*юбк|юбк[а-яё]*[\s-]*шотр|skort)/i.test(q)) {
    garmentType = 'skirt';
    patch.skirtSilhouette = 'skort';
    patch.styleName = 'Wrap skort';
    patch.length = patch.length ?? 'cropped';
    if (/(пугов|пугрв|кнопк|button)/i.test(q)) {
      patch.buttons = patch.buttons ?? 'minimal';
    }
  }

  // Skirt & dress silhouettes
  if (/(плиссе|плиссиров|гофре|аккордеон|теннисн|pleated|accordion|tennis\s+skirt)/i.test(q)) {
    patch.skirtSilhouette = 'pleated';
    patch.surfaceFinish = 'pleated';
    notes.push('Силуэт: плиссировка / складки');
  } else if (/(русалк|годе|трампет|mermaid|trumpet|godet)/i.test(q)) {
    patch.skirtSilhouette = 'mermaid';
    notes.push('Силуэт: русалка / годе');
  } else if (/(карандаш|футляр|бодикон|pencil|sheath|bodycon)/i.test(q)) {
    patch.skirtSilhouette = 'pencil';
    patch.fit = 'slim';
    notes.push('Силуэт: облегающий карандаш / футляр');
  } else if (/(солнц|бальн|принцесс|circle\s+skirt|ball\s+gown|princess\s+dress)/i.test(q)) {
    patch.skirtSilhouette = 'circle';
    notes.push('Силуэт: пышный солнце / принцесса');
  } else if (/(пузыр|bubble\s+(?:skirt|dress))/i.test(q)) {
    patch.skirtSilhouette = 'bubble';
    notes.push('Силуэт: юбка-баллон (bubble)');
  } else if (/(тюльпан|tulip\s+skirt)/i.test(q)) {
    patch.skirtSilhouette = 'tulip';
    notes.push('Силуэт: тюльпан');
  } else if (/(ярусн|волан|оборк|tiered|ruffle)/i.test(q)) {
    patch.skirtSilhouette = 'tiered';
    notes.push('Силуэт: ярусный / с воланами');
  } else if (/(с\s+разрез|разрезом|slit\s+skirt)/i.test(q)) {
    patch.skirtSilhouette = 'slit';
    notes.push('Деталь: высокий разрез');
  } else if (/(high[\s-]*low|спереди\s+короче)/i.test(q)) {
    patch.skirtSilhouette = 'high_low';
    patch.hemline = 'high_low';
    notes.push('Крой подола: high-low');
  } else if (/(а[\s-]*силуэт|трапец|a[\s-]*line)/i.test(q)) {
    patch.skirtSilhouette = 'a_line';
    notes.push('Силуэт: А-силуэт');
  }

  // Necklines, sleeves & finishes
  if (/(открыт\w*\s+плеч|off[\s-]*shoulder)/i.test(q)) patch.neckline = 'off_shoulder';
  else if (/(на\s+одно\s+плеч|one[\s-]*shoulder)/i.test(q)) patch.neckline = 'one_shoulder';
  else if (/(халтер|halter)/i.test(q)) patch.neckline = 'halter';
  else if (/(без\s+бретел|бандо|труба|strapless|bandeau|tube\s+top)/i.test(q)) patch.neckline = 'strapless';
  else if (/(водолазк|высокое\s+горл|turtleneck)/i.test(q)) { patch.neckline = 'turtleneck'; patch.collar = 'stand'; }
  else if (/(квадратн\w*\s+вырез|square[\s-]*neck)/i.test(q)) patch.neckline = 'square';
  else if (/(лодочк|boat[\s-]*neck)/i.test(q)) patch.neckline = 'boat';
  else if (/(мандарин|mandarin)/i.test(q)) { patch.neckline = 'mandarin'; patch.collar = 'stand'; }
  else if (/(без\s+воротник|collarless)/i.test(q)) patch.neckline = 'collarless';

  if (/(фонарик|puff[\s-]*sleeve)/i.test(q)) patch.sleeveStyle = 'puff';
  else if (/(епископ|bishop[\s-]*sleeve)/i.test(q)) patch.sleeveStyle = 'bishop';
  else if (/(на\s+тонких\s+бретел|спагетти|камисоль|spaghetti|camisole)/i.test(q)) {
    patch.sleeveStyle = 'spaghetti';
    patch.sleeves = 'sleeveless';
  }

  if (/(баск|peplum)/i.test(q)) patch.hemline = 'peplum';
  else if (/(разрез\w*\s+внизу|split[\s-]*hem)/i.test(q)) patch.hemline = 'split';
  else if (/(подворот|отворот|cuffed|folded[\s-]*hem)/i.test(q)) patch.hemline = 'cuffed';
  else if (/(на\s+запах|wrap\s+(?:dress|skirt|coat|top|blouse|cardigan|jumpsuit|trousers))/i.test(q)) { patch.hemline = 'wrap'; patch.belted = true; }
  else if (/(асимметр|asymmetric)/i.test(q)) patch.hemline = 'asymmetric';
  else if (/(с\s+вырезами|cut[\s-]*out)/i.test(q)) patch.hemline = 'cut_out';
  else if (/(открыт\w*\s+спин|backless)/i.test(q)) patch.hemline = 'backless';

  if (/(рван|с\s+дырк|ripped)/i.test(q)) patch.surfaceFinish = 'ripped';
  else if (/(пот[её]рт|distressed)/i.test(q)) patch.surfaceFinish = 'distressed';
  else if (/(пэчворк|patchwork)/i.test(q)) patch.surfaceFinish = 'patchwork';
  else if (/(с\s+косами|крупн\w*\s+вязк|cable[\s-]*knit)/i.test(q)) patch.surfaceFinish = 'cable_knit';
  else if (/(в\s+рубчик|ribbed)/i.test(q)) patch.surfaceFinish = 'ribbed';
  else if (/(пуховик|ст[её]ган|puffer|quilted)/i.test(q)) patch.surfaceFinish = 'quilted';
  else if (/(сетк|сетчат|mesh)/i.test(q)) patch.surfaceFinish = 'mesh';
  else if (/(полупрозрачн|прозрачн|шифон|sheer|chiffon)/i.test(q)) patch.surfaceFinish = 'sheer';
  else if (/(вышивк|вышит|орнамент|embroidered)/i.test(q)) patch.surfaceFinish = 'embroidered';
  else if (/(пайетк|sequin)/i.test(q)) patch.surfaceFinish = 'sequin';
  else if (/(кружевн|кпужевн|круживн|из\s+кружев|из\s+кпужев|ажурн|гипюр[а-яё]*\s+плат|lace\s+(?:dress|top|skirt|blouse|shirt))/i.test(q)) {
    patch.surfaceFinish = 'lace';
    notes.push('Фактура ткани: полностью из тонкого ажурного кружева');
  }

  if (/(с\s+поясом|на\s+поясе|belted)/i.test(q)) patch.belted = true;
  if (/(двубортн|double[\s-]*breasted)/i.test(q)) {
    patch.doubleBreasted = true;
    patch.buttons = patch.buttons ?? 'horn';
    notes.push('Застёжка: двубортная (2 ряда пуговиц)');
  } else if (/(однобортн|single[\s-]*breasted)/i.test(q)) {
    patch.doubleBreasted = false;
    patch.buttons = patch.buttons ?? 'minimal';
    notes.push('Застёжка: однобортная');
  }

  // Fit (do NOT let "широкие джинсы/брюки" falsely set fit="oversized" when legStyle="wide" already captured it)
  if (/(оверсайз|oversize|бокси|boxy|объ[её]мн)/i.test(q) || (/(широк)/i.test(q) && patch.legStyle !== 'wide')) {
    patch.fit = 'oversized';
    notes.push('Посадка: свободный oversize / boxy');
  } else if (/(притален|облега|узк|slim|fitted)/i.test(q)) {
    patch.fit = 'slim';
    notes.push('Посадка: приталенный силуэт');
  } else if (/(свободн|расслаб|relaxed)/i.test(q)) {
    patch.fit = 'relaxed';
    notes.push('Посадка: расслабленный крой');
  }

  // Length (supports comparative Russian: "короче", "ещё короче", "мини", "покороче", "длиннее", "longline")
  const prevLen = currentDetails?.length;
  const prevAdj = currentDetails?.lengthAdjustCm ?? 0;
  if (/(ультра-?мини|супер-?мини|очень коротк|сильно короч|ещ[её] короч|micro|ultra-?mini)/i.test(q)) {
    patch.length = 'cropped';
    patch.lengthAdjustCm = Math.max(-20, Math.min(prevAdj - 8, -8));
    notes.push(`Длина: ультра-мини (${patch.lengthAdjustCm} см от базы)`);
  } else if (/(укороч|кроп|crop|мини|коротк|короче|покороче|short|mini)/i.test(q)) {
    patch.length = 'cropped';
    if (prevLen === 'cropped') {
      patch.lengthAdjustCm = Math.max(-20, prevAdj - 6);
      notes.push(`Длина: ещё короче (${patch.lengthAdjustCm} см)`);
    } else {
      patch.lengthAdjustCm = 0;
      notes.push('Длина: короткая / мини');
    }
  } else if (/(макси|в пол|maxi)/i.test(q)) {
    patch.length = 'maxi';
    patch.lengthAdjustCm = 0;
    notes.push('Длина: макси (в пол)');
  } else if (/(длинн|удлин|подлиннее|elongated|longline)/i.test(q)) {
    patch.length =
      currentGarment === 'dress' || currentGarment === 'skirt'
        ? prevLen === 'midi'
          ? 'maxi'
          : 'midi'
        : 'elongated';
    patch.lengthAdjustCm = prevLen === patch.length ? Math.min(20, prevAdj + 6) : 0;
    notes.push('Длина: удлинённая (longline)');
  } else if (/(миди|midi)/i.test(q)) {
    patch.length = 'midi';
    patch.lengthAdjustCm = 0;
    notes.push('Длина: миди');
  }

  // Sweater / pullover: cozy crewneck long-sleeve knit with ribbed cuffs, NO hood and NO kangaroo pocket!
  if (isSweater) {
    patch.hood = false;
    patch.pockets = 'none';
    patch.collar = 'crew';
    patch.sleeves = 'long';
    patch.cuffs = 'ribbed';
    if (!patch.fit) patch.fit = 'relaxed';
    if (!materialType) {
      materialType = 'Хлопок';
      notes.push('Свитер с круглым вырезом и длинными рукавами (без капюшона)');
    }
  } else if (garmentType === 'hoodie' && !materialType) {
    materialType = 'Хлопок';
    notes.push('Материал: плотный хлопковый футер');
  }

  // Smart jacket subtypes: tailored blazer vs leather moto vs denim jacket
  if (garmentType === 'jacket') {
    if (/(пиджак|блейзер|жакет|blazer|suit)/i.test(q)) {
      const wantsCollarless = patch.neckline === 'collarless' || /(без\s+воротник|collarless)/i.test(q);
      patch.garmentForm = patch.garmentForm ?? 'blazer';
      if (wantsCollarless) {
        patch.collar = 'crew';
        patch.neckline = 'collarless';
      } else {
        patch.collar = 'lapel';
      }
      patch.zipper = 'none';
      patch.pockets = patch.pockets ?? 'welt';
      if (!materialType) {
        materialType = 'Шерсть';
        notes.push(wantsCollarless ? 'Костюмная шерсть для пиджака без воротника' : 'Костюмная шерсть для пиджака с лацканами');
      }
    } else if (/(косух|кожан|leather|biker|moto)/i.test(q)) {
      materialType = materialType ?? 'Эко-кожа';
      patch.collar = 'lapel';
      patch.zipper = 'front_full';
      notes.push('Косуха с металлической молнией');
    } else if (/(деним|джинс|denim)/i.test(q)) {
      patch.collar = 'classic';
      patch.zipper = 'none';
      patch.buttons = 'metal';
      patch.pockets = 'patch';
    }
  }

  // Sleeves
  if (/(без\s+рукав|sleeveless)/i.test(q)) {
    patch.sleeves = 'sleeveless';
    notes.push('Рукава: без рукавов');
  } else if (/(длинн\w*\s+рукав|с\s+длинн\w*\s+рукав|long\s+sleeve)/i.test(q)) {
    patch.sleeves = 'long';
    notes.push('Рукава: длинные');
  } else if (/(коротк\w*\s+рукав|short\s+sleeve)/i.test(q)) {
    patch.sleeves = 'short';
    notes.push('Рукава: короткие');
  }

  // Details
  if (/(капюшон|hood)/i.test(q)) {
    patch.hood = true;
    patch.collar = 'hood';
    notes.push('Деталь: объёмный капюшон');
  }
  if (/(молн|zip)/i.test(q)) {
    patch.zipper = /(половин|half|на груди)/i.test(q) ? 'half_zip' : 'front_full';
    notes.push('Застёжка: металлическая молния');
  }
  if (/(пуговиц|пуговк|пугрвк|пугрвиц|кнопк|button)/i.test(q)) {
    patch.buttons = /(скрыт|потайн)/i.test(q) ? 'concealed' : /(метал|кнопк|золот|серебр|gold|silver)/i.test(q) ? 'metal' : 'horn';
    notes.push('Застёжка: акцентные пуговицы');
  }
  if (/(карман|pocket)/i.test(q)) {
    if (/(карго|cargo)/i.test(q)) patch.pockets = 'cargo';
    else if (/(кенгуру|kangaroo)/i.test(q)) patch.pockets = 'kangaroo';
    else if (/(накладн|patch)/i.test(q)) patch.pockets = 'patch';
    else patch.pockets = 'welt';
    notes.push('Деталь: функциональные карманы');
  }
  if (/(воротник|стойк|лацкан|collar|lapel)/i.test(q) && !/(без\s+воротник|collarless)/i.test(q)) {
    if (/(стойк|stand)/i.test(q)) patch.collar = 'stand';
    else if (/(лацкан|lapel)/i.test(q)) patch.collar = 'lapel';
    else if (/(v-образ|вырез)/i.test(q)) patch.collar = 'v_neck';
    else patch.collar = 'classic';
    notes.push('Воротник: архитектурная линия горловины');
  }
  if (/(страз|кристалл|пайетк|бл[её]стк|сияющ|rhinestone|crystal|sequin|glitter|sparkl)/i.test(q)) {
    patch.pattern = 'rhinestones';
    notes.push('Декор поверхности: 3D-стразы и кристаллы по изделию');
  } else if (/(цветоч|в\s+цвет|с\s+цвет|ткань\s+цвет|цветы|цветов|розами|флорал|floral|flower|botanical)/i.test(q)) {
    patch.pattern = 'floral';
    notes.push('Принт ткани: цветочный (ботанический узор)');
  } else if (/(клетк|клетчат|тартан|шотландк|plaid|tartan|checkered)/i.test(q)) {
    patch.pattern = 'plaid';
    notes.push('Принт ткани: клетка / тартан');
  } else if (/(горош|горох|polka|dots)/i.test(q)) {
    patch.pattern = 'polka_dot';
    notes.push('Принт ткани: горошек');
  } else if (/(леопард|анималист|leopard|cheetah|animal)/i.test(q)) {
    patch.pattern = 'leopard';
    notes.push('Принт ткани: леопард');
  } else if (/(полоск|stripe)/i.test(q)) {
    patch.pattern = 'minimal_stripe';
    notes.push('Узор: минималистичная полоска');
  } else if (/(геометр|узор|орнамент|geometric)/i.test(q)) {
    patch.pattern = 'geometric';
    notes.push('Узор: геометрический акцент');
  }

  if (/(кружев|кпужев|кружив|кружэв|ажур|гипюр|lace)/i.test(q)) {
    const isFullLace = /(кружевн|кпужевн|круживн|из\s+кружев|из\s+кпужев|полностью\s+кружев|ажурн|гипюров|lace\s+(?:dress|top|skirt|blouse|shirt))/i.test(q);
    if (isFullLace) {
      patch.surfaceFinish = 'lace';
    }
    const zones: Array<'hem' | 'sleeves' | 'neckline'> = [];
    if (/(внизу|подол|по низу|по краю|снизу|hem|bottom)/i.test(q)) zones.push('hem');
    if (/(рукав|манжет|на\s+конц[а-яё]*\s+рукав|кра[юй]\s+рукав|sleeve|cuff)/i.test(q)) {
      zones.push('sleeves');
      // If user asks for lace on sleeve ends on a sleeveless garment, ensure sleeves exist so lace cuffs render!
      const effectiveSleeves = patch.sleeves ?? currentDetails?.sleeves;
      if (!effectiveSleeves || effectiveSleeves === 'sleeveless') {
        patch.sleeves = 'long';
      }
    }
    if (/(ключиц|вырез|горловин|декольте|сверху|плеч|neckline|collarbone|chest)/i.test(q)) zones.push('neckline');
    if (zones.length === 0) {
      if (isFullLace) zones.push('neckline', 'hem', 'sleeves');
      else zones.push('neckline', 'hem');
    }
    patch.laceZones = zones;
    const zoneLabels = zones.map((z) =>
      z === 'hem' ? 'внизу (подол)' : z === 'sleeves' ? 'на концах рукавов' : 'около ключиц',
    );
    notes.push(`Кружевная отделка: ${zoneLabels.join(', ')}`);
  }

  // Graphic / uploaded image placement detection (e.g. "в левом нижнем углу", "кошка нарисована")
  if (/(нарисов|рисун|картинк|иллюстрац|кошк|кот[её]н|собак|принт\s+с\s+фото|это\s+фото|в\s+(?:левом|правом)?\s*(?:нижнем|верхнем)?\s*угл|bottom\s+left|bottom\s+right|on\s+the\s+chest|graphic\s+print)/i.test(q)) {
    if (/(лев\w*\s+нижн|нижн\w*\s+лев|снизу\s+слев|слева\s+сниз|bottom[\s-]*left|lower[\s-]*left)/i.test(q)) {
      patch.graphicPlacement = 'bottom_left';
      notes.push('Графический принт: левый нижний угол');
    } else if (/(прав\w*\s+нижн|нижн\w*\s+прав|снизу\s+справ|справа\s+сниз|bottom[\s-]*right|lower[\s-]*right)/i.test(q)) {
      patch.graphicPlacement = 'bottom_right';
      notes.push('Графический принт: правый нижний угол');
    } else if (/(на\s+спин|сзади|back\s+print|on\s+the\s+back)/i.test(q)) {
      patch.graphicPlacement = 'back_center';
      notes.push('Графический принт: на спине');
    } else if (/(слева\s+на\s+груд|лев\w*\s+сторон\w*\s+груд|left\s+chest)/i.test(q)) {
      patch.graphicPlacement = 'left_chest';
      notes.push('Графический принт: слева на груди');
    } else if (/(справа\s+на\s+груд|прав\w*\s+сторон\w*\s+груд|right\s+chest)/i.test(q)) {
      patch.graphicPlacement = 'right_chest';
      notes.push('Графический принт: справа на груди');
    } else if (/(в\s+углу|угл\w*)/i.test(q)) {
      patch.graphicPlacement = 'bottom_left';
      notes.push('Графический принт: в нижнем углу');
    } else {
      patch.graphicPlacement = 'center_chest';
      notes.push('Графический принт: по центру груди');
    }
  }

  const quotedPrint = /["«]([^"»]{2,24})["»]/.exec(prompt);
  const unquotedPrint = /(?:с\s+надписью|надпись(?:ю)?)\s+([A-Za-zА-Яа-яЁё0-9][A-Za-zА-Яа-яЁё0-9\s_-]{1,20})/i.exec(prompt);
  if (quotedPrint?.[1]) {
    patch.printText = quotedPrint[1].trim();
    notes.push(`Надпись / принт: «${patch.printText}»`);
  } else if (unquotedPrint?.[1]) {
    patch.printText = unquotedPrint[1].trim().split(/[,.!?;]/)[0]!.trim().slice(0, 24);
    notes.push(`Надпись / принт: «${patch.printText}»`);
  }

  // Section 18: orthogonal 10-group constructive elements (223 types) parsed and stacked without clobbering explicit base attributes
  const constructiveMatches = parseConstructiveElementsFromPrompt(prompt);
  if (constructiveMatches.length > 0) {
    let workingDetails: CreateGarmentDetails = {
      ...DEFAULT_GARMENT_DETAILS[garmentType ?? currentGarment],
      ...(currentDetails ?? {}),
      ...patch,
    };
    for (const el of constructiveMatches) {
      const elPatch = applyConstructiveElement(workingDetails, el);
      // Preserve explicit primary overrides already parsed from prompt (rise, legStyle, fit, length, doubleBreasted, belted)
      for (const [k, v] of Object.entries(elPatch)) {
        if (k === 'construction') {
          patch.construction = v as CreateGarmentDetails['construction'];
          workingDetails = { ...workingDetails, construction: v as CreateGarmentDetails['construction'] };
        } else if ((patch as Record<string, unknown>)[k] === undefined && v !== undefined) {
          (patch as Record<string, unknown>)[k] = v;
          workingDetails = { ...workingDetails, [k]: v };
        }
      }
      notes.push(`Конструктивный элемент: ${el.ru}`);
    }
  }

  if (notes.length === 0) {
    notes.push('Минималистичный силуэт с чистыми швами SAMMI');
  }

  const finalGarment = garmentType ?? currentGarment;
  return {
    garmentType,
    colorFamily,
    materialType,
    detailsPatch: patch,
    summary: `Спецификация для «${finalGarment}» собрана из вашего описания (${notes.length} параметра учтено).`,
    styleNotes: notes,
  };
}

export function pickMatchingFabric(
  fabrics: FabricItem[],
  colorFamily?: ColorFamilyId,
  materialType?: FabricMaterialType,
): FabricItem | undefined {
  if (colorFamily && materialType) {
    const exact = fabrics.find((f) => f.active && f.colorFamily === colorFamily && f.materialType === materialType);
    if (exact) return exact;
  }
  if (colorFamily) {
    const byColor = fabrics.find((f) => f.active && f.colorFamily === colorFamily);
    if (byColor) return byColor;
  }
  if (materialType) {
    const byMat = fabrics.find((f) => f.active && f.materialType === materialType);
    if (byMat) return byMat;
  }
  return undefined;
}

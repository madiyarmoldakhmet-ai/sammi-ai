import type {
  ColorFamilyId,
  CreateGarmentDetails,
  CreateGarmentType,
  FabricMaterialType,
  GarmentInsideSpecs,
  PlacedDetailKind,
} from '@/features/platform/types';

export type StudioZoneId =
  | 'collar'
  | 'sleeves'
  | 'bodice'
  | 'waist'
  | 'skirt_hem'
  | 'pockets'
  | 'lining';

export interface StudioGarmentZone {
  id: StudioZoneId;
  labelRu: string;
  labelEn: string;
  /** Normalized % coordinates on the studio canvas */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Suggested replacement options when clicking "Заменить" on this zone */
  replaceOptions: {
    id: string;
    label: string;
    promptEn: string;
    detailsPatch?: Partial<CreateGarmentDetails>;
    insidePatch?: Partial<GarmentInsideSpecs>;
  }[];
  /** Action to apply when clicking "Убрать" on this zone */
  removeAction: {
    label: string;
    promptEn: string;
    detailsPatch?: Partial<CreateGarmentDetails>;
    insidePatch?: Partial<GarmentInsideSpecs>;
  };
}

export type StudioLibraryTab =
  | 'garment_parts'
  | 'hardware'
  | 'construction'
  | 'decor'
  | 'fabrics'
  | 'colors_prints';

export interface StudioElementItem {
  id: string;
  tab: Exclude<StudioLibraryTab, 'fabrics' | 'colors_prints'>;
  label: string;
  subtitle: string;
  /** Visual icon / motif key for clean crisp vector illustration */
  visual:
    | 'sleeve'
    | 'collar'
    | 'cuff'
    | 'pocket'
    | 'skirt'
    | 'trouser'
    | 'hood'
    | 'peplum'
    | 'belt'
    | 'panel'
    | 'slit'
    | 'button'
    | 'zipper'
    | 'snap'
    | 'hook'
    | 'eyelet'
    | 'buckle'
    | 'ring'
    | 'clasp'
    | 'lining'
    | 'dart'
    | 'seam'
    | 'pleat'
    | 'gather'
    | 'yoke'
    | 'relief'
    | 'interfacing'
    | 'edge'
    | 'join'
    | 'lace'
    | 'embroidery'
    | 'bow'
    | 'beads'
    | 'rhinestones'
    | 'applique'
    | 'ribbon'
    | 'braid'
    | 'ornament';
  defaultZone: StudioZoneId;
  promptEn: string;
  detailsPatch?: Partial<CreateGarmentDetails>;
  insidePatch?: Partial<GarmentInsideSpecs>;
  placedKind?: PlacedDetailKind;
}

export interface StudioFabricTypeItem {
  id: string;
  label: string;
  en: string;
  mappedMaterial: FabricMaterialType;
  swatchGradient: string;
  patternCss: string;
  description: string;
}

export interface StudioTextureFinishItem {
  id: string;
  label: string;
  en: string;
  surfaceFinish?: CreateGarmentDetails['surfaceFinish'];
  swatchCss: string;
}

export interface StudioColorOrPrintItem {
  id: string;
  kind: 'solid' | 'gradient' | 'print';
  label: string;
  colorFamily?: ColorFamilyId;
  hex?: string;
  gradientCss?: string;
  pattern?: CreateGarmentDetails['pattern'];
  promptEn: string;
}

/** Returns clickable interactive garment zones adapted to the current garment category */
export function getZonesForGarment(garmentType: CreateGarmentType): StudioGarmentZone[] {
  const isBottom = garmentType === 'jeans' || garmentType === 'trousers' || garmentType === 'skirt';

  if (isBottom) {
    return [
      {
        id: 'waist',
        labelRu: 'Пояс и посадка',
        labelEn: 'waistband and rise',
        x: 27,
        y: 12,
        w: 46,
        h: 14,
        replaceOptions: [
          { id: 'high', label: 'Высокая посадка', promptEn: 'high-waisted structured waistband', detailsPatch: { waistRise: 'high' } },
          { id: 'low', label: 'Низкая посадка', promptEn: 'low-rise waist sitting on hips', detailsPatch: { waistRise: 'low' } },
          { id: 'belted', label: 'С поясом и пряжкой', promptEn: 'tailored waistband with matching belt and buckle', detailsPatch: { belted: true } },
        ],
        removeAction: { label: 'Убрать пояс', promptEn: 'clean minimal waist without belt', detailsPatch: { belted: false } },
      },
      {
        id: 'pockets',
        labelRu: 'Карманы',
        labelEn: 'pockets',
        x: 25,
        y: 26,
        w: 50,
        h: 18,
        replaceOptions: [
          { id: 'patch', label: 'Накладные карманы', promptEn: 'visible structured patch pockets', detailsPatch: { pockets: 'patch' } },
          { id: 'cargo', label: 'Карго-карманы', promptEn: 'utility cargo flap pockets', detailsPatch: { pockets: 'cargo' } },
          { id: 'welt', label: 'Прорезные карманы', promptEn: 'clean tailored welt pockets', detailsPatch: { pockets: 'welt' } },
        ],
        removeAction: { label: 'Убрать карманы', promptEn: 'smooth seamless front with no pockets', detailsPatch: { pockets: 'none' } },
      },
      {
        id: 'skirt_hem',
        labelRu: garmentType === 'skirt' ? 'Юбка и подол' : 'Брючины и низ',
        labelEn: garmentType === 'skirt' ? 'skirt silhouette and hem' : 'trouser legs and hem',
        x: 22,
        y: 45,
        w: 56,
        h: 42,
        replaceOptions:
          garmentType === 'skirt'
            ? [
                { id: 'pleated', label: 'Плиссированная юбка', promptEn: 'knife-pleated skirt silhouette', detailsPatch: { skirtSilhouette: 'pleated' } },
                { id: 'slit', label: 'Юбка с разрезом', promptEn: 'tailored skirt with front side slit', detailsPatch: { skirtSilhouette: 'slit' } },
                { id: 'lace_hem', label: 'Кружевной подол', promptEn: 'delicate scalloped lace trim along the bottom hem', detailsPatch: { laceZones: ['hem'] } },
              ]
            : [
                { id: 'flare', label: 'Клёш от колена', promptEn: 'flared leg silhouette widening smoothly toward hem', detailsPatch: { legStyle: 'flare' } },
                { id: 'wide', label: 'Широкие трубы', promptEn: 'wide-leg palazzo straight silhouette', detailsPatch: { legStyle: 'wide' } },
                { id: 'straight', label: 'Прямой крой', promptEn: 'classic straight leg cut', detailsPatch: { legStyle: 'straight' } },
              ],
        removeAction: { label: 'Укоротить длину', promptEn: 'cropped shorter length', detailsPatch: { length: 'cropped' } },
      },
      {
        id: 'lining',
        labelRu: 'Изнанка / Подкладка',
        labelEn: 'inner lining and interior',
        x: 68,
        y: 14,
        w: 24,
        h: 14,
        replaceOptions: [
          { id: 'silk', label: 'Шёлковая подкладка', promptEn: 'smooth satin silk interior lining', insidePatch: { liningFabric: 'silk_satin' } },
          { id: 'viscose', label: 'Вискозная подкладка', promptEn: 'breathable viscose interior lining', insidePatch: { liningFabric: 'viscose' } },
        ],
        removeAction: { label: 'Без подкладки', promptEn: 'unlined clean interior seams', insidePatch: { liningFabric: 'none' } },
      },
    ];
  }

  return [
    {
      id: 'collar',
      labelRu: 'Воротник и вырез',
      labelEn: 'collar and neckline',
      x: 34,
      y: 10,
      w: 32,
      h: 14,
      replaceOptions: [
        { id: 'square', label: 'Квадратный вырез', promptEn: 'clean sculpted square neckline', detailsPatch: { neckline: 'square', collar: 'crew' } },
        { id: 'v_neck', label: 'V-образный вырез', promptEn: 'elegant deep V-neck collar', detailsPatch: { neckline: 'v_neck', collar: 'v_neck' } },
        { id: 'lapel', label: 'Английский лацкан', promptEn: 'tailored notched lapel collar', detailsPatch: { collar: 'lapel' } },
        { id: 'stand', label: 'Воротник-стойка', promptEn: 'minimalist mandarin stand collar', detailsPatch: { collar: 'stand' } },
      ],
      removeAction: { label: 'Убрать воротник', promptEn: 'clean collarless open neckline', detailsPatch: { collar: 'crew', neckline: 'collarless' } },
    },
    {
      id: 'sleeves',
      labelRu: 'Рукава и манжеты',
      labelEn: 'sleeves and cuffs',
      x: 12,
      y: 22,
      w: 24,
      h: 36,
      replaceOptions: [
        { id: 'bishop', label: 'Объёмные епископские', promptEn: 'voluminous long bishop sleeves gathered at wrist cuffs', detailsPatch: { sleeves: 'long', sleeveStyle: 'bishop', cuffs: 'buttoned' } },
        { id: 'puff', label: 'Рукава-фонарики', promptEn: 'sculpted puff sleeves', detailsPatch: { sleeves: 'short', sleeveStyle: 'puff' } },
        { id: 'short', label: 'Короткий рукав', promptEn: 'clean short tailored sleeves', detailsPatch: { sleeves: 'short', sleeveStyle: 'standard' } },
        { id: 'lace_cuff', label: 'Кружево на манжетах', promptEn: 'delicate lace trim along the sleeve cuffs', detailsPatch: { laceZones: ['sleeves'] } },
      ],
      removeAction: { label: 'Убрать рукава', promptEn: 'sleeveless clean armhole finish', detailsPatch: { sleeves: 'sleeveless', cuffs: 'none' } },
    },
    {
      id: 'bodice',
      labelRu: 'Лиф / Корпус',
      labelEn: 'bodice and front torso',
      x: 34,
      y: 25,
      w: 32,
      h: 22,
      replaceOptions: [
        { id: 'fitted', label: 'Приталенный корсетный', promptEn: 'tailored fitted bodice with vertical princess seams', detailsPatch: { fit: 'slim' } },
        { id: 'double', label: 'Двубортная застёжка', promptEn: 'double-breasted button front closure', detailsPatch: { doubleBreasted: true, buttons: 'metal' } },
        { id: 'relaxed', label: 'Свободный силуэт', promptEn: 'relaxed architectural drape bodice', detailsPatch: { fit: 'relaxed' } },
      ],
      removeAction: { label: 'Очистить декор лифа', promptEn: 'minimal smooth clean bodice with no extra hardware', detailsPatch: { buttons: 'none', zipper: 'none', pattern: 'solid' } },
    },
    {
      id: 'waist',
      labelRu: 'Талия / Пояс',
      labelEn: 'waistline and belt',
      x: 32,
      y: 47,
      w: 36,
      h: 11,
      replaceOptions: [
        { id: 'belt_fabric', label: 'Тканевый пояс-лента', promptEn: 'matching fabric waist tie belt', detailsPatch: { belted: true } },
        { id: 'peplum', label: 'Баска на талии', promptEn: 'sculpted peplum waist flare', detailsPatch: { hemline: 'peplum' } },
      ],
      removeAction: { label: 'Убрать пояс', promptEn: 'clean seamless waistline without belt', detailsPatch: { belted: false } },
    },
    {
      id: 'pockets',
      labelRu: 'Карманы',
      labelEn: 'pockets',
      x: 64,
      y: 44,
      w: 22,
      h: 16,
      replaceOptions: [
        { id: 'patch', label: 'Накладные карманы', promptEn: 'tailored patch pockets with clean stitching', detailsPatch: { pockets: 'patch' } },
        { id: 'welt', label: 'Прорезные карманы', promptEn: 'discreet welt pockets', detailsPatch: { pockets: 'welt' } },
        { id: 'cargo', label: 'Объёмные карго', promptEn: 'structured cargo flap pockets', detailsPatch: { pockets: 'cargo' } },
      ],
      removeAction: { label: 'Убрать карманы', promptEn: 'smooth sides with no exterior pockets', detailsPatch: { pockets: 'none' } },
    },
    {
      id: 'skirt_hem',
      labelRu: garmentType === 'dress' || garmentType === 'coat' ? 'Юбка и подол' : 'Нижний край',
      labelEn: 'lower hem and skirt',
      x: 24,
      y: 59,
      w: 52,
      h: 31,
      replaceOptions: [
        { id: 'a_line', label: 'Широкая А-силуэт', promptEn: 'full flared A-line skirt with soft folds', detailsPatch: { skirtSilhouette: 'a_line', length: 'midi' } },
        { id: 'lace_hem', label: 'Кружево по подолу', promptEn: 'delicate scalloped lace border along the bottom hem', detailsPatch: { laceZones: ['hem'] } },
        { id: 'slit', label: 'Высокий разрез', promptEn: 'clean tailored side leg slit', detailsPatch: { hemline: 'split', skirtSilhouette: 'slit' } },
        { id: 'maxi', label: 'Длина макси', promptEn: 'floor-sweeping maxi length', detailsPatch: { length: 'maxi' } },
      ],
      removeAction: { label: 'Сделать короче', promptEn: 'cropped shorter mini hem length', detailsPatch: { length: 'cropped' } },
    },
    {
      id: 'lining',
      labelRu: 'Изнанка / Подкладка',
      labelEn: 'interior lining and inner pocket',
      x: 68,
      y: 12,
      w: 24,
      h: 14,
      replaceOptions: [
        { id: 'silk', label: 'Шёлковая подкладка', promptEn: 'luxurious contrasting silk satin interior lining', insidePatch: { liningFabric: 'silk_satin', liningColorHex: '#D8B4C8' } },
        { id: 'inner_zip', label: 'Внутренний карман на молнии', promptEn: 'hidden interior zip pocket', insidePatch: { innerPocket: 'chest_zip' } },
        { id: 'label', label: 'Именная бирка SAMMI', promptEn: 'woven SAMMI atelier neck label', insidePatch: { labelType: 'sammi_standard' } },
      ],
      removeAction: { label: 'Без подкладки', promptEn: 'unlined interior construction', insidePatch: { liningFabric: 'none', innerPocket: 'none' } },
    },
  ];
}

export const STUDIO_LIBRARY_TABS: readonly { id: StudioLibraryTab; label: string }[] = [
  { id: 'garment_parts', label: 'Одежда' },
  { id: 'hardware', label: 'Фурнитура' },
  { id: 'construction', label: 'Конструкция' },
  { id: 'decor', label: 'Декор' },
  { id: 'fabrics', label: 'Ткани' },
  { id: 'colors_prints', label: 'Цвет и принты' },
];

/** Categories A, B, C, D from the specification */
export const STUDIO_ELEMENTS: readonly StudioElementItem[] = [
  // А. Основные элементы одежды (12)
  { id: 'part_sleeves', tab: 'garment_parts', label: 'Рукава', subtitle: 'Объёмные / прямые', visual: 'sleeve', defaultZone: 'sleeves', promptEn: 'sculpted long voluminous sleeves gathered neatly at wrist', detailsPatch: { sleeves: 'long', sleeveStyle: 'bishop' } },
  { id: 'part_collar', tab: 'garment_parts', label: 'Воротник', subtitle: 'Отложной / лацкан', visual: 'collar', defaultZone: 'collar', promptEn: 'tailored structured collar at neckline', detailsPatch: { collar: 'lapel' } },
  { id: 'part_cuffs', tab: 'garment_parts', label: 'Манжеты', subtitle: 'На пуговицах', visual: 'cuff', defaultZone: 'sleeves', promptEn: 'crisp buttoned wrist cuffs', detailsPatch: { cuffs: 'buttoned' } },
  { id: 'part_pockets', tab: 'garment_parts', label: 'Карманы', subtitle: 'Накладные / прорезные', visual: 'pocket', defaultZone: 'pockets', promptEn: 'clean tailored patch pockets', detailsPatch: { pockets: 'patch' } },
  { id: 'part_skirt', tab: 'garment_parts', label: 'Юбка', subtitle: 'Пышный А-силуэт', visual: 'skirt', defaultZone: 'skirt_hem', promptEn: 'full flared A-line skirt with soft flowing pleats', detailsPatch: { skirtSilhouette: 'a_line' } },
  { id: 'part_trouser_leg', tab: 'garment_parts', label: 'Брючины', subtitle: 'Клёш / широкие', visual: 'trouser', defaultZone: 'skirt_hem', promptEn: 'tailored wide-leg flared trousers cut', detailsPatch: { legStyle: 'flare' } },
  { id: 'part_hood', tab: 'garment_parts', label: 'Капюшон', subtitle: 'Объёмный двойной', visual: 'hood', defaultZone: 'collar', promptEn: 'structured double-layered hood', detailsPatch: { hood: true, collar: 'hood' } },
  { id: 'part_peplum', tab: 'garment_parts', label: 'Баска', subtitle: 'Волан на талии', visual: 'peplum', defaultZone: 'waist', promptEn: 'sculpted waist peplum flare', detailsPatch: { hemline: 'peplum' } },
  { id: 'part_belt', tab: 'garment_parts', label: 'Пояс', subtitle: 'Талиевый акцент', visual: 'belt', defaultZone: 'waist', promptEn: 'matching tailored waist belt', detailsPatch: { belted: true } },
  { id: 'part_inserts', tab: 'garment_parts', label: 'Вставки', subtitle: 'Контрастные панели', visual: 'panel', defaultZone: 'bodice', promptEn: 'architectural tonal fabric panel inserts' },
  { id: 'part_slit', tab: 'garment_parts', label: 'Разрез', subtitle: 'Боковой / передний', visual: 'slit', defaultZone: 'skirt_hem', promptEn: 'clean high tailored side slit', detailsPatch: { hemline: 'split' } },
  { id: 'part_decor_panel', tab: 'garment_parts', label: 'Декор. панели', subtitle: 'Рельефные вставки', visual: 'panel', defaultZone: 'bodice', promptEn: 'structured decorative front seam panels' },

  // Б. Фурнитура (8)
  { id: 'hw_buttons', tab: 'hardware', label: 'Пуговицы', subtitle: 'Классика / металл', visual: 'button', defaultZone: 'bodice', promptEn: 'polished tailored buttons sewn cleanly down the front', detailsPatch: { buttons: 'metal' }, placedKind: 'button_gold' },
  { id: 'hw_zipper', tab: 'hardware', label: 'Молния', subtitle: 'Металл / потайная', visual: 'zipper', defaultZone: 'bodice', promptEn: 'sleek metallic front zipper closure', detailsPatch: { zipper: 'front_full' }, placedKind: 'zipper_silver' },
  { id: 'hw_snaps', tab: 'hardware', label: 'Кнопки-застёжки', subtitle: 'Металлические', visual: 'snap', defaultZone: 'bodice', promptEn: 'polished metal snap fastener buttons', placedKind: 'snap_button' },
  { id: 'hw_hooks', tab: 'hardware', label: 'Крючки', subtitle: 'Корсетная застёжка', visual: 'hook', defaultZone: 'bodice', promptEn: 'delicate tailored hook-and-eye front fasteners' },
  { id: 'hw_eyelets', tab: 'hardware', label: 'Люверсы', subtitle: 'Шнуровка / кольца', visual: 'eyelet', defaultZone: 'bodice', promptEn: 'metallic grommet eyelets along the edge' },
  { id: 'hw_buckles', tab: 'hardware', label: 'Пряжки', subtitle: 'Для пояса и манжет', visual: 'buckle', defaultZone: 'waist', promptEn: 'brushed metallic belt buckle hardware', detailsPatch: { belted: true }, placedKind: 'belt_buckle' },
  { id: 'hw_rings', tab: 'hardware', label: 'Кольца', subtitle: 'Декор-кольца', visual: 'ring', defaultZone: 'waist', promptEn: 'minimalist polished metal D-ring hardware' },
  { id: 'hw_clasps', tab: 'hardware', label: 'Застёжки', subtitle: 'Карабины / клёванты', visual: 'clasp', defaultZone: 'collar', promptEn: 'sculpted couture clasp fastener', placedKind: 'toggle_horn' },

  // В. Конструктивные элементы (10 — сохраняются в параметрах конструкции / изнанки!)
  { id: 'con_lining', tab: 'construction', label: 'Подкладка', subtitle: 'Шёлк / вискоза', visual: 'lining', defaultZone: 'lining', promptEn: 'smooth contrasting satin silk interior lining', insidePatch: { liningFabric: 'silk_satin', liningColorHex: '#D8B4C8' } },
  { id: 'con_darts', tab: 'construction', label: 'Вытачки', subtitle: 'Точная посадка', visual: 'dart', defaultZone: 'bodice', promptEn: 'tailored bust and waist darts for crisp anatomical fit', detailsPatch: { fit: 'slim' } },
  { id: 'con_seams', tab: 'construction', label: 'Швы', subtitle: 'Французские / отстрочка', visual: 'seam', defaultZone: 'lining', promptEn: 'clean French luxury interior seams and fine topstitching', insidePatch: { seamFinish: 'french_luxury' } },
  { id: 'con_pleats', tab: 'construction', label: 'Складки', subtitle: 'Бантовые / плиссе', visual: 'pleat', defaultZone: 'skirt_hem', promptEn: 'structured tailored pleats with crisp drape', detailsPatch: { skirtSilhouette: 'pleated', surfaceFinish: 'pleated' } },
  { id: 'con_gathers', tab: 'construction', label: 'Сборки', subtitle: 'Мягкая драпировка', visual: 'gather', defaultZone: 'waist', promptEn: 'soft gathered ruching at waist and sleeve head', detailsPatch: { hemline: 'ruched' } },
  { id: 'con_yoke', tab: 'construction', label: 'Кокетка', subtitle: 'Плечевая / спинка', visual: 'yoke', defaultZone: 'collar', promptEn: 'structured tailored shoulder yoke seam' },
  { id: 'con_reliefs', tab: 'construction', label: 'Рельефы', subtitle: 'Рельефные линии', visual: 'relief', defaultZone: 'bodice', promptEn: 'sculpted vertical princess relief seams shaping the silhouette' },
  { id: 'con_interfacing', tab: 'construction', label: 'Дублирующий слой', subtitle: 'Форма воротника/борта', visual: 'interfacing', defaultZone: 'lining', promptEn: 'structured fusible interfacing for crisp collar and lapel shape', insidePatch: { liningNotes: 'Дублирование борта и воротника флизелином' } },
  { id: 'con_edge_finish', tab: 'construction', label: 'Обработка краёв', subtitle: 'Косая бейка / рулик', visual: 'edge', defaultZone: 'lining', promptEn: 'bias-bound luxury interior edge finishing', insidePatch: { seamFinish: 'bias_bound' } },
  { id: 'con_join', tab: 'construction', label: 'Соединение деталей', subtitle: 'Втачной / реглан', visual: 'join', defaultZone: 'sleeves', promptEn: 'precision set-in tailored seam construction' },

  // Г. Декор (10)
  { id: 'dec_lace', tab: 'decor', label: 'Кружево', subtitle: 'Подол / рукава / вырез', visual: 'lace', defaultZone: 'skirt_hem', promptEn: 'delicate scalloped floral lace trim', detailsPatch: { laceZones: ['hem', 'sleeves'] } },
  { id: 'dec_embroidery', tab: 'decor', label: 'Вышивка', subtitle: 'Тонкие нити в тон', visual: 'embroidery', defaultZone: 'bodice', promptEn: 'intricate tonal couture embroidery motif', detailsPatch: { surfaceFinish: 'embroidered' } },
  { id: 'dec_bows', tab: 'decor', label: 'Банты', subtitle: 'Шёлковые / бархат', visual: 'bow', defaultZone: 'waist', promptEn: 'tailored satin ribbon bow accent', placedKind: 'bow_ribbon' },
  { id: 'dec_beads', tab: 'decor', label: 'Бисер', subtitle: 'Ручная расшивка', visual: 'beads', defaultZone: 'collar', promptEn: 'delicate hand-stitched glass beadwork along neckline' },
  { id: 'dec_rhinestones', tab: 'decor', label: 'Стразы', subtitle: 'Кристальное сияние', visual: 'rhinestones', defaultZone: 'bodice', promptEn: 'subtle sparkling crystal rhinestones scattered cleanly', detailsPatch: { pattern: 'rhinestones' }, placedKind: 'rhinestone_star' },
  { id: 'dec_applique', tab: 'decor', label: 'Аппликации', subtitle: 'Объёмный декор', visual: 'applique', defaultZone: 'bodice', promptEn: 'sculpted 3D fabric floral applique' },
  { id: 'dec_ribbons', tab: 'decor', label: 'Декор. ленты', subtitle: 'Атласная отделка', visual: 'ribbon', defaultZone: 'sleeves', promptEn: 'fine satin ribbon piping detail' },
  { id: 'dec_embroidered_pattern', tab: 'decor', label: 'Вышитые узоры', subtitle: 'Орнамент / флора', visual: 'embroidery', defaultZone: 'skirt_hem', promptEn: 'botanical embroidered border pattern', detailsPatch: { surfaceFinish: 'embroidered' } },
  { id: 'dec_braid', tab: 'decor', label: 'Тесьма', subtitle: 'Твидовая / плетёная', visual: 'braid', defaultZone: 'collar', promptEn: 'woven couture braid trim along edges' },
  { id: 'dec_ornament', tab: 'decor', label: 'Украшения', subtitle: 'Брошь / жемчуг', visual: 'ornament', defaultZone: 'collar', promptEn: 'refined pearl brooch jewel accent', placedKind: 'button_pearl' },
];

/** Category E1: 15 Fabric Types with realistic CSS material swatches */
export const STUDIO_FABRIC_TYPES: readonly StudioFabricTypeItem[] = [
  { id: 'ft_cotton', label: 'Хлопок', en: 'cotton', mappedMaterial: 'Хлопок', swatchGradient: 'linear-gradient(135deg, #efeae4 0%, #dcd4ca 100%)', patternCss: 'repeating-linear-gradient(45deg, rgba(0,0,0,0.04) 0 2px, transparent 2px 4px)', description: 'Дышащий, держит форму' },
  { id: 'ft_silk', label: 'Шёлк', en: 'silk', mappedMaterial: 'Шёлк', swatchGradient: 'linear-gradient(125deg, #f7ece4 0%, #e4cfc2 48%, #fbf5f0 70%, #d8bfb0 100%)', patternCss: 'none', description: 'Благородный мягкий блеск' },
  { id: 'ft_satin', label: 'Атлас', en: 'silk satin', mappedMaterial: 'Шёлк', swatchGradient: 'linear-gradient(120deg, #681c2c 0%, #9b354b 45%, #4b101d 100%)', patternCss: 'none', description: 'Гладкий глянцевый перелив' },
  { id: 'ft_velvet', label: 'Бархат', en: 'plush velvet', mappedMaterial: 'Вельвет', swatchGradient: 'radial-gradient(circle at 30% 30%, #6d2236, #2d0b14)', patternCss: 'none', description: 'Глубокий ворс, вечерний' },
  { id: 'ft_denim', label: 'Деним', en: 'indigo denim', mappedMaterial: 'Деним', swatchGradient: 'linear-gradient(135deg, #3c5472 0%, #273951 100%)', patternCss: 'repeating-linear-gradient(-45deg, rgba(255,255,255,0.09) 0 1px, transparent 1px 3px)', description: 'Плотный диагональный твил' },
  { id: 'ft_linen', label: 'Лён', en: 'natural linen', mappedMaterial: 'Лён', swatchGradient: 'linear-gradient(135deg, #e7dfd2 0%, #d2c5b1 100%)', patternCss: 'repeating-linear-gradient(0deg, rgba(90,70,50,0.07) 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, rgba(90,70,50,0.07) 0 1px, transparent 1px 4px)', description: 'Фактурное летнее переплетение' },
  { id: 'ft_wool', label: 'Шерсть', en: 'tailoring wool', mappedMaterial: 'Шерсть', swatchGradient: 'linear-gradient(135deg, #4b4744 0%, #34302d 100%)', patternCss: 'repeating-linear-gradient(60deg, rgba(255,255,255,0.05) 0 2px, transparent 2px 5px)', description: 'Костюмная и пальтовая' },
  { id: 'ft_knit', label: 'Трикотаж', en: 'fine knit jersey', mappedMaterial: 'Хлопок', swatchGradient: 'linear-gradient(135deg, #d7cec4 0%, #beb3a7 100%)', patternCss: 'repeating-linear-gradient(90deg, rgba(0,0,0,0.07) 0 2px, transparent 2px 5px)', description: 'Эластичный, мягко облегает' },
  { id: 'ft_chiffon', label: 'Шифон', en: 'sheer airy chiffon', mappedMaterial: 'Шёлк', swatchGradient: 'linear-gradient(135deg, rgba(246,232,235,0.95) 0%, rgba(226,204,210,0.85) 100%)', patternCss: 'none', description: 'Лёгкий полупрозрачный' },
  { id: 'ft_organza', label: 'Органза', en: 'crisp sheer organza', mappedMaterial: 'Полиэстер', swatchGradient: 'linear-gradient(135deg, #fbf7f9 0%, #e5dae3 50%, #ffffff 100%)', patternCss: 'none', description: 'Держит архитектурный объём' },
  { id: 'ft_leather', label: 'Кожа', en: 'smooth leather', mappedMaterial: 'Эко-кожа', swatchGradient: 'linear-gradient(135deg, #2d292a 0%, #141213 55%, #3d3638 100%)', patternCss: 'none', description: 'Гладкая, плотная, структурная' },
  { id: 'ft_suede', label: 'Замша', en: 'soft brushed suede', mappedMaterial: 'Эко-кожа', swatchGradient: 'linear-gradient(135deg, #8b674c 0%, #6d4f38 100%)', patternCss: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 0)', description: 'Бархатистая матовая фактура' },
  { id: 'ft_lace', label: 'Кружево', en: 'delicate floral lace', mappedMaterial: 'Шёлк', swatchGradient: 'linear-gradient(135deg, #5d1b2b 0%, #3d0f1b 100%)', patternCss: 'radial-gradient(circle, rgba(255,255,255,0.22) 1.5px, transparent 2px)', description: 'Ажурное полотно / гипюр' },
  { id: 'ft_viscose', label: 'Вискоза', en: 'draped viscose', mappedMaterial: 'Полиэстер', swatchGradient: 'linear-gradient(135deg, #dad2cc 0%, #c4bab2 100%)', patternCss: 'none', description: 'Струящаяся, комфортная' },
  { id: 'ft_polyester', label: 'Полиэстер', en: 'matte technical polyester', mappedMaterial: 'Полиэстер', swatchGradient: 'linear-gradient(135deg, #cfd4da 0%, #aeb6bf 100%)', patternCss: 'none', description: 'Износостойкий, не мнётся' },
];

/** Category E2: 10 Visual Textures */
export const STUDIO_VISUAL_TEXTURES: readonly StudioTextureFinishItem[] = [
  { id: 'tx_smooth', label: 'Гладкая', en: 'smooth flat weave', surfaceFinish: 'standard', swatchCss: 'linear-gradient(135deg, #e9e4de, #d5cdc4)' },
  { id: 'tx_relief', label: 'Рельефная', en: 'sculpted textured jacquard', surfaceFinish: 'cable_knit', swatchCss: 'repeating-linear-gradient(45deg, #d7cfc6 0 4px, #c4b9ae 4px 8px)' },
  { id: 'tx_matte', label: 'Матовая', en: 'soft matte finish', surfaceFinish: 'standard', swatchCss: 'linear-gradient(135deg, #cfc8c0, #bfb7ae)' },
  { id: 'tx_glossy', label: 'Глянцевая', en: 'lustrous glossy sheen', surfaceFinish: 'standard', swatchCss: 'linear-gradient(125deg, #772538 0%, #b55269 45%, #49111f 100%)' },
  { id: 'tx_ribbed', label: 'Рубчатая', en: 'fine ribbed knit texture', surfaceFinish: 'ribbed', swatchCss: 'repeating-linear-gradient(90deg, #d8d0c7 0 3px, #bfb5aa 3px 6px)' },
  { id: 'tx_pleated', label: 'Плиссированная', en: 'crisp accordion pleated', surfaceFinish: 'pleated', swatchCss: 'repeating-linear-gradient(90deg, #e8e1d9 0 6px, #c4b9ad 6px 10px)' },
  { id: 'tx_crinkled', label: 'Жатая', en: 'crinkled textured drape', surfaceFinish: 'standard', swatchCss: 'repeating-linear-gradient(15deg, #e2dad1 0 3px, #cfc5ba 3px 6px)' },
  { id: 'tx_patterned', label: 'С узором', en: 'woven tonal jacquard pattern', surfaceFinish: 'standard', swatchCss: 'radial-gradient(circle, #b5a79a 2px, #e3dbd2 2px)' },
  { id: 'tx_embroidered', label: 'С вышивкой', en: 'rich embroidered surface', surfaceFinish: 'embroidered', swatchCss: 'repeating-linear-gradient(-45deg, #682032 0 2px, #e5d8dc 2px 7px)' },
  { id: 'tx_woven', label: 'Эффект плетения', en: 'boucle tweed basketweave', surfaceFinish: 'standard', swatchCss: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.08) 0 2px, transparent 2px 6px), repeating-linear-gradient(90deg, rgba(0,0,0,0.08) 0 2px, transparent 2px 6px), #ddd5cc' },
];

/** Category F: Colors, Gradients & Prints (color change NEVER alters garment shape!) */
export const STUDIO_COLORS_AND_PRINTS: readonly StudioColorOrPrintItem[] = [
  // Solids
  { id: 'col_burgundy', kind: 'solid', label: 'Бордовый', colorFamily: 'burgundy', hex: '#5D1725', promptEn: 'deep burgundy wine color' },
  { id: 'col_black', kind: 'solid', label: 'Чёрный', colorFamily: 'black', hex: '#1B191A', promptEn: 'deep jet black color' },
  { id: 'col_milk', kind: 'solid', label: 'Молочный', colorFamily: 'milk', hex: '#F4EFE8', promptEn: 'warm ivory milk cream color' },
  { id: 'col_beige', kind: 'solid', label: 'Бежевый', colorFamily: 'beige', hex: '#CBB89D', promptEn: 'warm camel beige color' },
  { id: 'col_brown', kind: 'solid', label: 'Шоколад', colorFamily: 'brown', hex: '#4F3527', promptEn: 'rich espresso chocolate brown color' },
  { id: 'col_navy', kind: 'solid', label: 'Тёмно-синий', colorFamily: 'navy', hex: '#1F2D45', promptEn: 'midnight navy blue color' },
  { id: 'col_emerald', kind: 'solid', label: 'Изумруд', colorFamily: 'emerald', hex: '#1F4D3D', promptEn: 'deep emerald forest green color' },
  { id: 'col_pink', kind: 'solid', label: 'Пыльно-розовый', colorFamily: 'pink', hex: '#CFA0A8', promptEn: 'muted dusty rose pink color' },
  { id: 'col_purple', kind: 'solid', label: 'Пурпурный', colorFamily: 'purple', hex: '#5A3278', promptEn: 'deep plum violet purple color' },
  { id: 'col_gray', kind: 'solid', label: 'Графит', colorFamily: 'gray', hex: '#63656A', promptEn: 'tailored charcoal graphite gray color' },
  // Gradients
  { id: 'grad_wine_rose', kind: 'gradient', label: 'Омбре Бордо → Роза', colorFamily: 'burgundy', gradientCss: 'linear-gradient(180deg, #4B101D 0%, #B86B7B 100%)', promptEn: 'smooth ombre gradient fading from deep burgundy at top to dusty rose at hem' },
  { id: 'grad_noir_silver', kind: 'gradient', label: 'Омбре Графит → Шёлк', colorFamily: 'gray', gradientCss: 'linear-gradient(180deg, #1E1E22 0%, #C7C9CE 100%)', promptEn: 'smooth ombre gradient from jet black to pale silver gray' },
  { id: 'grad_sand_espresso', kind: 'gradient', label: 'Омбре Песок → Кофе', colorFamily: 'beige', gradientCss: 'linear-gradient(180deg, #E7D8C5 0%, #5B3C2B 100%)', promptEn: 'smooth ombre gradient from warm sand beige to espresso brown' },
  // Prints
  { id: 'pr_stripe', kind: 'print', label: 'Полоска', pattern: 'minimal_stripe', promptEn: 'fine vertical tailored pinstripe pattern' },
  { id: 'pr_plaid', kind: 'print', label: 'Клетка', pattern: 'plaid', promptEn: 'classic woven plaid tartan check pattern' },
  { id: 'pr_floral', kind: 'print', label: 'Цветочный принт', pattern: 'floral', promptEn: 'refined botanical floral print motif' },
  { id: 'pr_geometric', kind: 'print', label: 'Геометрия', pattern: 'geometric', promptEn: 'minimalist modern geometric print' },
  { id: 'pr_polka', kind: 'print', label: 'Горошек', pattern: 'polka_dot', promptEn: 'delicate classic polka dot print' },
  { id: 'pr_abstract', kind: 'print', label: 'Абстракция', pattern: 'monogram', promptEn: 'artistic painterly abstract couture print' },
];

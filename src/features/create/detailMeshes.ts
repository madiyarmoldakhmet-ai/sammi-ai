import * as THREE from 'three';
import type { PlacedDetailKind, PlacedGarmentDetail } from '@/features/platform/types';
import type { SammiLang } from '@/shared/i18n/i18n';

export type DetailCategoryId = 'all' | 'buttons' | 'bows' | 'pockets' | 'hardware' | 'decor';

export interface DetailCategoryMeta {
  id: DetailCategoryId;
  label: string;
}

export const DETAIL_CATEGORIES: readonly DetailCategoryMeta[] = [
  { id: 'all', label: 'Все' },
  { id: 'buttons', label: 'Пуговицы' },
  { id: 'bows', label: 'Банты' },
  { id: 'pockets', label: 'Карманы' },
  { id: 'hardware', label: 'Фурнитура' },
  { id: 'decor', label: 'Декор' },
];

export interface DetailColorSwatch {
  id: string;
  label: string;
  hex: string; // 'fabric' means inherit garment fabric color
}

export const DETAIL_COLOR_SWATCHES: readonly DetailColorSwatch[] = [
  { id: 'fabric', label: 'В цвет ткани', hex: 'fabric' },
  { id: 'black', label: 'Чёрный', hex: '#18181B' },
  { id: 'ivory', label: 'Молочный / жемчуг', hex: '#FAF7F0' },
  { id: 'gold', label: 'Золото', hex: '#D4AF37' },
  { id: 'silver', label: 'Серебро', hex: '#D4D4D8' },
  { id: 'rosegold', label: 'Розовое золото', hex: '#E0A39A' },
  { id: 'purple', label: 'Пурпурный', hex: '#7C3AED' },
  { id: 'pink', label: 'Розовый', hex: '#EC4899' },
  { id: 'red', label: 'Красный', hex: '#DC2626' },
  { id: 'burgundy', label: 'Бордовый', hex: '#7F1D1D' },
  { id: 'emerald', label: 'Изумрудный', hex: '#059669' },
  { id: 'mint', label: 'Мятный', hex: '#6EE7B7' },
  { id: 'blue', label: 'Синий', hex: '#2563EB' },
  { id: 'sky', label: 'Голубой', hex: '#60A5FA' },
  { id: 'brown', label: 'Шоколад / дерево', hex: '#5C3A21' },
  { id: 'beige', label: 'Бежевый', hex: '#D6C7B2' },
];

export interface DetailCatalogEntry {
  kind: PlacedDetailKind;
  category: Exclude<DetailCategoryId, 'all'>;
  label: string;
  shortLabel: string;
  icon: string;
  defaultColor: string;
  defaultScale: number;
}

export const PLACED_DETAIL_CATALOG: readonly DetailCatalogEntry[] = [
  // Buttons — Round, Square, Diamond, Oval, Hexagon, Flower, Heart, Pearl, Gold, Wood, Toggle, Snap (12)
  { kind: 'button_classic', category: 'buttons', label: 'Пуговица круглая (классика)', shortLabel: 'Круглая', icon: '🔘', defaultColor: '#27272A', defaultScale: 1.0 },
  { kind: 'button_square', category: 'buttons', label: 'Пуговица квадратная', shortLabel: 'Квадратная', icon: '◼️', defaultColor: '#18181B', defaultScale: 1.0 },
  { kind: 'button_diamond', category: 'buttons', label: 'Пуговица ромб', shortLabel: 'Ромб', icon: '◆', defaultColor: '#D4AF37', defaultScale: 1.0 },
  { kind: 'button_oval', category: 'buttons', label: 'Пуговица овальная', shortLabel: 'Овальная', icon: '⬭', defaultColor: '#5C3A21', defaultScale: 1.0 },
  { kind: 'button_hex', category: 'buttons', label: 'Пуговица шестигранная', shortLabel: 'Шестигран.', icon: '⬡', defaultColor: '#D4D4D8', defaultScale: 1.0 },
  { kind: 'button_flower', category: 'buttons', label: 'Пуговица-цветок', shortLabel: 'Цветок-пуг.', icon: '✿', defaultColor: '#FAF7F0', defaultScale: 1.0 },
  { kind: 'button_heart', category: 'buttons', label: 'Пуговица-сердце', shortLabel: 'Сердце', icon: '🩷', defaultColor: '#EC4899', defaultScale: 1.0 },
  { kind: 'button_pearl', category: 'buttons', label: 'Перламутровая пуговица', shortLabel: 'Жемчуг', icon: '⚪', defaultColor: '#FAF7F0', defaultScale: 1.0 },
  { kind: 'button_gold', category: 'buttons', label: 'Золотая пуговица', shortLabel: 'Золотая', icon: '🟡', defaultColor: '#D4AF37', defaultScale: 1.0 },
  { kind: 'button_wood', category: 'buttons', label: 'Деревянная пуговица', shortLabel: 'Дерево', icon: '🟤', defaultColor: '#6B4226', defaultScale: 1.05 },
  { kind: 'toggle_horn', category: 'buttons', label: 'Застёжка-клык (дафлкот)', shortLabel: 'Клык', icon: '🦴', defaultColor: '#5C3A21', defaultScale: 1.0 },
  { kind: 'snap_button', category: 'buttons', label: 'Кнопка-застёжка', shortLabel: 'Кнопка', icon: '⊙', defaultColor: '#D4D4D8', defaultScale: 1.0 },

  // Bows — Classic, Oversized Butterfly, Minimalist Tie, Double-Layer, Long Streamers, Pearl Center (6)
  { kind: 'bow_ribbon', category: 'bows', label: 'Бант классический', shortLabel: 'Бант класс.', icon: '🎀', defaultColor: '#EC4899', defaultScale: 1.0 },
  { kind: 'bow_butterfly', category: 'bows', label: 'Пышный бант-бабочка', shortLabel: 'Пышный', icon: '🦋', defaultColor: '#DC2626', defaultScale: 1.05 },
  { kind: 'bow_minimal', category: 'bows', label: 'Тонкий бант-шнурок (balletcore)', shortLabel: 'Тонкий', icon: '〰️', defaultColor: '#18181B', defaultScale: 1.0 },
  { kind: 'bow_double', category: 'bows', label: 'Двойной многослойный бант', shortLabel: 'Двойной', icon: '🎗️', defaultColor: '#7C3AED', defaultScale: 1.0 },
  { kind: 'bow_long_tails', category: 'bows', label: 'Бант с длинными лентами', shortLabel: 'Длин. ленты', icon: '🎀', defaultColor: '#FAF7F0', defaultScale: 1.0 },
  { kind: 'bow_pearl', category: 'bows', label: 'Бант с жемчужиной в центре', shortLabel: 'С жемчугом', icon: '🦪', defaultColor: '#18181B', defaultScale: 1.0 },

  // Pockets (5)
  { kind: 'pocket_patch', category: 'pockets', label: 'Накладной карман', shortLabel: 'Накладной', icon: '▢', defaultColor: 'fabric', defaultScale: 1.0 },
  { kind: 'pocket_cargo', category: 'pockets', label: 'Карман-карго с клапаном', shortLabel: 'Карго', icon: '📦', defaultColor: 'fabric', defaultScale: 1.0 },
  { kind: 'pocket_welt', category: 'pockets', label: 'Прорезной карман', shortLabel: 'Прорезной', icon: '▭', defaultColor: 'fabric', defaultScale: 1.0 },
  { kind: 'pocket_zip', category: 'pockets', label: 'Карман на молнии', shortLabel: 'С молнией', icon: '⌸', defaultColor: '#D4D4D8', defaultScale: 1.0 },
  { kind: 'pocket_heart', category: 'pockets', label: 'Карман-сердце', shortLabel: 'Карм. ♡', icon: '♡', defaultColor: 'fabric', defaultScale: 1.0 },

  // Zippers & Hardware (6)
  { kind: 'zipper_silver', category: 'hardware', label: 'Молния металлическая', shortLabel: 'Молния', icon: '🤐', defaultColor: '#D4D4D8', defaultScale: 1.0 },
  { kind: 'belt_buckle', category: 'hardware', label: 'Пряжка / ремешок', shortLabel: 'Пряжка', icon: '⬜', defaultColor: '#D4AF37', defaultScale: 1.0 },
  { kind: 'stud_metal', category: 'hardware', label: 'Шип / заклёпка', shortLabel: 'Заклёпка', icon: '✦', defaultColor: '#E4E4E7', defaultScale: 1.0 },
  { kind: 'grommet_eyelet', category: 'hardware', label: 'Люверс металлический', shortLabel: 'Люверс', icon: '⭕', defaultColor: '#D4D4D8', defaultScale: 1.0 },
  { kind: 'chain_accent', category: 'hardware', label: 'Декоративная цепь', shortLabel: 'Цепь', icon: '⛓️', defaultColor: '#D4D4D8', defaultScale: 1.0 },
  { kind: 'safety_pin', category: 'hardware', label: 'Декор-булавка', shortLabel: 'Булавка', icon: '🧷', defaultColor: '#D4AF37', defaultScale: 1.0 },

  // Decor & Couture Accents (5)
  { kind: 'patch_sammi', category: 'decor', label: 'Шеврон / нашивка SAMMI', shortLabel: 'Нашивка', icon: '🏷️', defaultColor: '#7C3AED', defaultScale: 1.0 },
  { kind: 'rhinestone_star', category: 'decor', label: 'Страз-звезда', shortLabel: 'Звезда', icon: '⭐', defaultColor: '#FAF7F0', defaultScale: 1.0 },
  { kind: 'flower_rosette', category: 'decor', label: 'Объёмный цветок (розетка)', shortLabel: 'Цветок', icon: '🌹', defaultColor: '#DC2626', defaultScale: 1.0 },
  { kind: 'ribbon_lace', category: 'decor', label: 'Корсетная шнуровка', shortLabel: 'Шнуровка', icon: '✕', defaultColor: '#18181B', defaultScale: 1.0 },
  { kind: 'epaulette_strap', category: 'decor', label: 'Погон / пата с пуговицей', shortLabel: 'Пата', icon: '▬', defaultColor: 'fabric', defaultScale: 1.0 },
];

const DETAIL_CATEGORY_I18N: Record<DetailCategoryId, { kz: string; en: string }> = {
  all: { kz: 'Барлығы', en: 'All' },
  buttons: { kz: 'Түймелер', en: 'Buttons' },
  bows: { kz: 'Банттар', en: 'Bows' },
  pockets: { kz: 'Қалталар', en: 'Pockets' },
  hardware: { kz: 'Фурнитура', en: 'Hardware' },
  decor: { kz: 'Декор', en: 'Decor' },
};

const DETAIL_COLOR_I18N: Record<string, { kz: string; en: string }> = {
  fabric: { kz: 'Мата түсінде', en: 'Match fabric' },
  black: { kz: 'Қара', en: 'Black' },
  ivory: { kz: 'Сүтті / інжу', en: 'Ivory / Pearl' },
  gold: { kz: 'Алтын', en: 'Gold' },
  silver: { kz: 'Күміс', en: 'Silver' },
  rosegold: { kz: 'Қызғылт алтын', en: 'Rose Gold' },
  purple: { kz: 'Күлгін', en: 'Purple' },
  pink: { kz: 'Қызғылт', en: 'Pink' },
  red: { kz: 'Қызыл', en: 'Red' },
  burgundy: { kz: 'Бордо', en: 'Burgundy' },
  emerald: { kz: 'Зүбәржат', en: 'Emerald' },
  mint: { kz: 'Жалбыз', en: 'Mint' },
  blue: { kz: 'Көк', en: 'Blue' },
  sky: { kz: 'Көгілдір', en: 'Sky Blue' },
  brown: { kz: 'Шоколад / ағаш', en: 'Brown / Wood' },
  beige: { kz: 'Сарғыш', en: 'Beige' },
};

const DETAIL_KIND_I18N: Record<PlacedDetailKind, { kz: string; en: string }> = {
  button_classic: { kz: 'Дөңгелек', en: 'Round' },
  button_square: { kz: 'Шаршы', en: 'Square' },
  button_diamond: { kz: 'Ромб', en: 'Diamond' },
  button_oval: { kz: 'Сопақ', en: 'Oval' },
  button_hex: { kz: 'Алтыбұрыш', en: 'Hexagon' },
  button_flower: { kz: 'Гүл-түйме', en: 'Flower Btn' },
  button_heart: { kz: 'Жүрек', en: 'Heart' },
  button_pearl: { kz: 'Інжу', en: 'Pearl' },
  button_gold: { kz: 'Алтын', en: 'Gold' },
  button_wood: { kz: 'Ағаш', en: 'Wood' },
  toggle_horn: { kz: 'Мүйіз ілгек', en: 'Horn Toggle' },
  snap_button: { kz: 'Батырма', en: 'Snap' },
  bow_ribbon: { kz: 'Классик бант', en: 'Classic Bow' },
  bow_butterfly: { kz: 'Көбелек бант', en: 'Butterfly Bow' },
  bow_minimal: { kz: 'Жіңішке бант', en: 'Slim Bow' },
  bow_double: { kz: 'Қос бант', en: 'Double Bow' },
  bow_long_tails: { kz: 'Ұзын таспа', en: 'Long Tails' },
  bow_pearl: { kz: 'Інжулі бант', en: 'Pearl Bow' },
  pocket_patch: { kz: 'Жапсырма', en: 'Patch Pocket' },
  pocket_cargo: { kz: 'Карго', en: 'Cargo' },
  pocket_welt: { kz: 'Тілік қалта', en: 'Welt Pocket' },
  pocket_zip: { kz: 'Сыдырмалы', en: 'Zip Pocket' },
  pocket_heart: { kz: 'Жүрек қалта', en: 'Heart Pocket' },
  zipper_silver: { kz: 'Сыдырма', en: 'Zipper' },
  belt_buckle: { kz: 'Тоға / белдік', en: 'Buckle' },
  stud_metal: { kz: 'Тойтарма', en: 'Metal Stud' },
  grommet_eyelet: { kz: 'Люверс', en: 'Eyelet' },
  chain_accent: { kz: 'Шынжыр', en: 'Chain' },
  safety_pin: { kz: 'Түйреуіш', en: 'Safety Pin' },
  patch_sammi: { kz: 'Шеврон', en: 'Patch' },
  rhinestone_star: { kz: 'Жұлдыз', en: 'Crystal Star' },
  flower_rosette: { kz: 'Гүл-розетка', en: 'Rosette' },
  ribbon_lace: { kz: 'Шнуровка', en: 'Corset Lace' },
  epaulette_strap: { kz: 'Погон', en: 'Epaulette' },
};

export function getDetailCategoryLabel(id: DetailCategoryId, lang: SammiLang): string {
  if (lang === 'ru') return DETAIL_CATEGORIES.find((c) => c.id === id)?.label ?? id;
  return DETAIL_CATEGORY_I18N[id]?.[lang] ?? id;
}

export function getDetailColorLabel(id: string, lang: SammiLang): string {
  if (lang === 'ru') return DETAIL_COLOR_SWATCHES.find((c) => c.id === id)?.label ?? id;
  return DETAIL_COLOR_I18N[id]?.[lang] ?? id;
}

export function getDetailShortLabel(kind: PlacedDetailKind, lang: SammiLang): string {
  if (lang === 'ru') return PLACED_DETAIL_CATALOG.find((c) => c.kind === kind)?.shortLabel ?? kind;
  return DETAIL_KIND_I18N[kind]?.[lang] ?? kind;
}

function createHeartShape(scale: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, -0.75 * scale);
  s.bezierCurveTo(0.95 * scale, -0.15 * scale, 1.05 * scale, 0.72 * scale, 0.45 * scale, 0.85 * scale);
  s.bezierCurveTo(0.15 * scale, 0.92 * scale, 0, 0.65 * scale, 0, 0.48 * scale);
  s.bezierCurveTo(0, 0.65 * scale, -0.15 * scale, 0.92 * scale, -0.45 * scale, 0.85 * scale);
  s.bezierCurveTo(-1.05 * scale, 0.72 * scale, -0.95 * scale, -0.15 * scale, 0, -0.75 * scale);
  return s;
}

function createStarShape(outerR: number, innerR: number, points = 5): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / points + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

function createRoundedSquareShape(half: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const r = Math.min(radius, half * 0.45);
  s.moveTo(-half + r, -half);
  s.lineTo(half - r, -half);
  s.quadraticCurveTo(half, -half, half, -half + r);
  s.lineTo(half, half - r);
  s.quadraticCurveTo(half, half, half - r, half);
  s.lineTo(-half + r, half);
  s.quadraticCurveTo(-half, half, -half, half - r);
  s.lineTo(-half, -half + r);
  s.quadraticCurveTo(-half, -half, -half + r, -half);
  return s;
}

function resolveDetailColor(colorHex: string | undefined, fabricHex: string, fallbackHex: string): THREE.Color {
  if (!colorHex || colorHex === 'fabric') {
    return new THREE.Color(fabricHex || fallbackHex);
  }
  return new THREE.Color(colorHex);
}

function addThreadHoles(
  group: THREE.Group,
  positions: readonly (readonly [number, number])[],
  mainColor: THREE.Color,
  z = 0.0042,
) {
  const holeColor = mainColor.getHSL({ h: 0, s: 0, l: 0 }).l > 0.55 ? 0x52525b : 0x09090b;
  const holeMat = new THREE.MeshBasicMaterial({ color: holeColor });
  for (const [hx, hy] of positions) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, 0.0018, 8), holeMat);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(hx, hy, z);
    group.add(hole);
  }
}

/**
 * Builds a clean, sculpted 3D detail mesh oriented flush along the garment surface normal.
 * Every detail respects user-selected colorHex (or 'fabric' to match garment fabric).
 */
export function buildPlacedDetailMesh(
  detail: PlacedGarmentDetail,
  fabricHex: string,
  isDraft = false,
): THREE.Group {
  const group = new THREE.Group();
  const isMatchFabric = !detail.colorHex || detail.colorHex === 'fabric';
  const mainColor = resolveDetailColor(detail.colorHex, fabricHex, '#27272A');

  if (
    detail.kind === 'button_classic' ||
    detail.kind === 'button_pearl' ||
    detail.kind === 'button_gold' ||
    detail.kind === 'button_wood'
  ) {
    const isPearl = detail.kind === 'button_pearl';
    const isGold = detail.kind === 'button_gold';
    const isWood = detail.kind === 'button_wood';
    const mat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: isPearl ? 0.16 : isGold ? 0.22 : isWood ? 0.78 : 0.42,
      metalness: isGold ? 0.85 : isPearl ? 0.08 : isWood ? 0.02 : 0.15,
      clearcoat: isPearl ? 0.85 : isWood ? 0.05 : 0.2,
    });
    const r = isWood ? 0.013 : 0.0115;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, 0.0048, 22), mat);
    disc.rotation.x = Math.PI / 2;
    group.add(disc);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.88, 0.0018, 10, 22), mat);
    rim.position.z = 0.0024;
    group.add(rim);

    addThreadHoles(group, [[-0.0028, 0.0028], [0.0028, 0.0028], [-0.0028, -0.0028], [0.0028, -0.0028]], mainColor, 0.0028);
  } else if (detail.kind === 'button_square') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: 0.34,
      metalness: 0.18,
      clearcoat: 0.35,
    });
    const geom = new THREE.ExtrudeGeometry(createRoundedSquareShape(0.0115, 0.0026), {
      depth: 0.0042,
      bevelEnabled: true,
      bevelThickness: 0.0011,
      bevelSize: 0.0010,
      bevelSegments: 2,
    });
    const body = new THREE.Mesh(geom, mat);
    body.position.z = 0.0004;
    group.add(body);
    addThreadHoles(group, [[-0.0032, 0.0032], [0.0032, 0.0032], [-0.0032, -0.0032], [0.0032, -0.0032]], mainColor, 0.0056);
  } else if (detail.kind === 'button_diamond') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: 0.22,
      metalness: 0.65,
      clearcoat: 0.55,
    });
    const geom = new THREE.ExtrudeGeometry(createRoundedSquareShape(0.014, 0.0022), {
      depth: 0.0048,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.0016,
      bevelSegments: 2,
    });
    const diamond = new THREE.Mesh(geom, mat);
    diamond.rotation.z = Math.PI / 4;
    diamond.position.z = 0.0008;
    group.add(diamond);
    addThreadHoles(group, [[0, 0.0042], [0, -0.0042]], mainColor, 0.0072);
  } else if (detail.kind === 'button_oval') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: 0.38,
      metalness: 0.15,
      clearcoat: 0.3,
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.0145, 0.0055, 22), mat);
    disc.rotation.x = Math.PI / 2;
    disc.scale.set(0.76, 1.32, 1);
    group.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0124, 0.002, 10, 22), mat);
    rim.scale.set(0.76, 1.32, 1);
    rim.position.z = 0.0028;
    group.add(rim);
    addThreadHoles(group, [[0, 0.0048], [0, -0.0048]], mainColor, 0.0034);
  } else if (detail.kind === 'button_hex') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: 0.28,
      metalness: 0.55,
      clearcoat: 0.35,
    });
    const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.016, 0.0058, 6), mat);
    hex.rotation.x = Math.PI / 2;
    group.add(hex);
    addThreadHoles(group, [[-0.0038, 0], [0.0038, 0]], mainColor, 0.0034);
  } else if (detail.kind === 'button_flower') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: 0.24,
      metalness: 0.1,
      clearcoat: 0.65,
    });
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 + Math.PI / 2;
      const petal = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0075, 0.005, 14), mat);
      petal.rotation.x = Math.PI / 2;
      petal.position.set(Math.cos(a) * 0.0085, Math.sin(a) * 0.0085, 0.0025);
      group.add(petal);
    }
    const center = new THREE.Mesh(
      new THREE.SphereGeometry(0.0055, 12, 10),
      new THREE.MeshPhysicalMaterial({ color: mainColor.clone().multiplyScalar(0.85), roughness: 0.2, clearcoat: 0.8 }),
    );
    center.scale.set(1, 1, 0.65);
    center.position.z = 0.005;
    group.add(center);
  } else if (detail.kind === 'button_heart') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: 0.26,
      metalness: 0.12,
      clearcoat: 0.6,
    });
    const geom = new THREE.ExtrudeGeometry(createHeartShape(0.017), {
      depth: 0.0055,
      bevelEnabled: true,
      bevelThickness: 0.0015,
      bevelSize: 0.0014,
      bevelSegments: 3,
    });
    const heart = new THREE.Mesh(geom, mat);
    heart.position.z = 0.001;
    group.add(heart);
  } else if (detail.kind === 'toggle_horn') {
    const hornMat = new THREE.MeshPhysicalMaterial({ color: mainColor, roughness: 0.48, clearcoat: 0.25 });
    const cordMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.85 });

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.0075, 0.046, 12), hornMat);
    horn.rotation.z = -Math.PI / 2;
    horn.position.set(0.006, 0, 0.007);
    group.add(horn);

    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0024, 8, 18), cordMat);
    loop.scale.set(1.35, 0.55, 0.6);
    loop.position.set(-0.018, 0, 0.004);
    group.add(loop);

    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.004), cordMat);
    tab.position.set(-0.032, 0, 0.003);
    group.add(tab);
  } else if (detail.kind === 'snap_button') {
    const metalMat = new THREE.MeshStandardMaterial({ color: mainColor, metalness: 0.82, roughness: 0.24 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.0045, 20), metalMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = 0.0022;
    group.add(cap);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.0065, 0.0014, 8, 18), metalMat);
    inner.position.z = 0.0046;
    group.add(inner);
  } else if (
    detail.kind === 'bow_ribbon' ||
    detail.kind === 'bow_butterfly' ||
    detail.kind === 'bow_minimal' ||
    detail.kind === 'bow_double' ||
    detail.kind === 'bow_long_tails' ||
    detail.kind === 'bow_pearl'
  ) {
    const isMinimal = detail.kind === 'bow_minimal';
    const isButterfly = detail.kind === 'bow_butterfly';
    const isDouble = detail.kind === 'bow_double';
    const isLong = detail.kind === 'bow_long_tails';
    const isPearlBow = detail.kind === 'bow_pearl';

    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: isButterfly || isPearlBow ? 0.24 : 0.34,
      sheen: 0.8,
      sheenRoughness: 0.35,
    });

    const knotR = isMinimal ? 0.007 : isButterfly ? 0.015 : 0.012;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(knotR, 16, 12), ribbonMat);
    knot.scale.set(0.92, 0.85, 0.72);
    knot.position.z = 0.008;
    group.add(knot);

    if (isPearlBow) {
      const pearl = new THREE.Mesh(
        new THREE.SphereGeometry(0.0085, 16, 14),
        new THREE.MeshPhysicalMaterial({ color: 0xfaf7ef, roughness: 0.12, metalness: 0.05, clearcoat: 1.0 }),
      );
      pearl.position.z = 0.015;
      group.add(pearl);
    }

    const loopR = isMinimal ? 0.015 : isButterfly ? 0.026 : 0.018;
    const loopTube = isMinimal ? 0.003 : isButterfly ? 0.0095 : 0.0065;
    const loopX = isMinimal ? 0.019 : isButterfly ? 0.032 : 0.024;
    const tailW = isMinimal ? 0.005 : isButterfly ? 0.016 : 0.011;
    const tailLen = isLong ? 0.095 : isMinimal ? 0.052 : 0.048;

    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(loopR, loopTube, 10, 22), ribbonMat);
      loop.position.set(side * loopX, 0.004, 0.007);
      loop.scale.set(isButterfly ? 1.35 : 1.25, isButterfly ? 0.92 : 0.76, 0.62);
      loop.rotation.z = side * (isButterfly ? 0.12 : 0.18);
      group.add(loop);

      if (isDouble) {
        const outerLoop = new THREE.Mesh(new THREE.TorusGeometry(loopR * 1.32, loopTube * 0.85, 10, 22), ribbonMat);
        outerLoop.position.set(side * (loopX * 1.18), -0.005, 0.0045);
        outerLoop.scale.set(1.25, 0.72, 0.55);
        outerLoop.rotation.z = side * -0.15;
        group.add(outerLoop);
      }

      const tail = new THREE.Mesh(new THREE.BoxGeometry(tailW, tailLen, 0.0028), ribbonMat);
      tail.position.set(side * (isMinimal ? 0.011 : 0.015), -(tailLen * 0.55), 0.005);
      tail.rotation.z = side * (isLong ? 0.13 : 0.24);
      group.add(tail);
    }
  } else if (detail.kind === 'pocket_patch' || detail.kind === 'pocket_cargo') {
    const isCargo = detail.kind === 'pocket_cargo';
    const baseColor = isMatchFabric ? new THREE.Color(fabricHex).multiplyScalar(0.88) : mainColor;
    const mat = new THREE.MeshPhysicalMaterial({
      color: baseColor,
      roughness: 0.78,
      sheen: 0.45,
      sheenRoughness: 0.7,
    });
    const w = isCargo ? 0.095 : 0.082;
    const h = isCargo ? 0.115 : 0.092;
    const d = isCargo ? 0.018 : 0.009;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    body.position.z = d * 0.5;
    group.add(body);

    const flap = new THREE.Mesh(
      new THREE.BoxGeometry(w * 1.03, isCargo ? 0.032 : 0.014, d * 0.5 + 0.004),
      new THREE.MeshPhysicalMaterial({ color: baseColor.clone().multiplyScalar(0.9), roughness: 0.75 }),
    );
    flap.position.set(0, h * 0.5 - (isCargo ? 0.015 : 0.007), d * 0.75);
    group.add(flap);

    if (isCargo) {
      const snap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.005, 0.005, 0.004, 14),
        new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.8, roughness: 0.25 }),
      );
      snap.rotation.x = Math.PI / 2;
      snap.position.set(0, h * 0.5 - 0.022, d + 0.005);
      group.add(snap);
    }
  } else if (detail.kind === 'pocket_welt') {
    const weltColor = isMatchFabric ? new THREE.Color(fabricHex).multiplyScalar(0.84) : mainColor;
    const weltMat = new THREE.MeshPhysicalMaterial({ color: weltColor, roughness: 0.76, sheen: 0.4 });
    const slitMat = new THREE.MeshBasicMaterial({ color: 0x111114 });
    const welt = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.018, 0.006), weltMat);
    welt.position.z = 0.003;
    group.add(welt);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.003, 0.002), slitMat);
    slit.position.set(0, 0.007, 0.006);
    group.add(slit);
  } else if (detail.kind === 'pocket_zip') {
    const metalMat = new THREE.MeshStandardMaterial({ color: mainColor, metalness: 0.84, roughness: 0.24 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(fabricHex).multiplyScalar(0.75), roughness: 0.82 });
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.018, 0.004), tapeMat);
    tape.position.z = 0.002;
    group.add(tape);
    const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.006, 0.006), metalMat);
    teeth.position.z = 0.0045;
    group.add(teeth);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.007), metalMat);
    pull.position.set(0.036, -0.006, 0.008);
    group.add(pull);
  } else if (detail.kind === 'pocket_heart') {
    const baseColor = isMatchFabric ? new THREE.Color(fabricHex).multiplyScalar(0.88) : mainColor;
    const mat = new THREE.MeshPhysicalMaterial({ color: baseColor, roughness: 0.76, sheen: 0.5 });
    const geom = new THREE.ExtrudeGeometry(createHeartShape(0.052), {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.0018,
      bevelSize: 0.0018,
      bevelSegments: 2,
    });
    const heartPocket = new THREE.Mesh(geom, mat);
    heartPocket.position.z = 0.001;
    group.add(heartPocket);
  } else if (detail.kind === 'zipper_silver') {
    const metalMat = new THREE.MeshStandardMaterial({ color: mainColor, metalness: 0.85, roughness: 0.22 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.85 });
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.16, 0.004), tapeMat);
    tape.position.z = 0.002;
    group.add(tape);

    const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.155, 0.007), metalMat);
    teeth.position.z = 0.004;
    group.add(teeth);

    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.022, 0.008), metalMat);
    pull.position.set(0, 0.068, 0.008);
    group.add(pull);
  } else if (detail.kind === 'belt_buckle') {
    const metalMat = new THREE.MeshStandardMaterial({ color: mainColor, metalness: 0.85, roughness: 0.22 });
    const strapMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(fabricHex).multiplyScalar(0.75),
      roughness: 0.72,
    });
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.026, 0.005), strapMat);
    strap.position.z = 0.0025;
    group.add(strap);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.004, 10, 4), metalMat);
    ring.rotation.z = Math.PI / 4;
    ring.scale.set(1.2, 0.85, 0.6);
    ring.position.z = 0.006;
    group.add(ring);
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.0035, 0.004), metalMat);
    pin.position.z = 0.008;
    group.add(pin);
  } else if (detail.kind === 'stud_metal') {
    const metalMat = new THREE.MeshStandardMaterial({ color: mainColor, metalness: 0.88, roughness: 0.2 });
    const stud = new THREE.Mesh(new THREE.ConeGeometry(0.0095, 0.010, 4), metalMat);
    stud.rotation.x = Math.PI / 2;
    stud.rotation.y = Math.PI / 4;
    stud.position.z = 0.005;
    group.add(stud);
  } else if (detail.kind === 'grommet_eyelet') {
    const metalMat = new THREE.MeshStandardMaterial({ color: mainColor, metalness: 0.85, roughness: 0.24 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0036, 12, 24), metalMat);
    ring.position.z = 0.003;
    group.add(ring);
    const innerHole = new THREE.Mesh(
      new THREE.CircleGeometry(0.0075, 18),
      new THREE.MeshBasicMaterial({ color: 0x111114 }),
    );
    innerHole.position.z = 0.002;
    group.add(innerHole);
  } else if (detail.kind === 'chain_accent') {
    const metalMat = new THREE.MeshStandardMaterial({ color: mainColor, metalness: 0.9, roughness: 0.18 });
    for (let i = -3; i <= 3; i++) {
      const t = i / 3;
      const x = t * 0.068;
      const y = -0.024 * (1 - t * t);
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.010, 0.0024, 8, 16), metalMat);
      link.position.set(x, y, 0.006);
      link.scale.set(1.25, 0.72, 0.7);
      link.rotation.x = i % 2 === 0 ? 0.25 : 1.05;
      group.add(link);
    }
  } else if (detail.kind === 'safety_pin') {
    const metalMat = new THREE.MeshStandardMaterial({ color: mainColor, metalness: 0.9, roughness: 0.18 });
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.052, 8), metalMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, 0.006, 0.005);
    group.add(topBar);
    const botBar = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.052, 8), metalMat);
    botBar.rotation.z = Math.PI / 2;
    botBar.position.set(0, -0.006, 0.005);
    group.add(botBar);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.006, 0.002, 8, 16), metalMat);
    coil.position.set(-0.026, 0, 0.005);
    group.add(coil);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.015, 0.006), metalMat);
    clasp.position.set(0.026, 0, 0.005);
    group.add(clasp);
  } else if (detail.kind === 'patch_sammi') {
    const badgeMat = new THREE.MeshStandardMaterial({ color: 0x141417, roughness: 0.68 });
    const borderMat = new THREE.MeshStandardMaterial({ color: mainColor, roughness: 0.42 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.028, 0.005), badgeMat);
    plate.position.z = 0.003;
    group.add(plate);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.034, 0.003), borderMat);
    frame.position.z = 0.0015;
    group.add(frame);
  } else if (detail.kind === 'rhinestone_star') {
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: 0.08,
      metalness: 0.35,
      clearcoat: 1.0,
      reflectivity: 1.0,
    });
    const geom = new THREE.ExtrudeGeometry(createStarShape(0.022, 0.0095, 5), {
      depth: 0.005,
      bevelEnabled: true,
      bevelThickness: 0.0022,
      bevelSize: 0.0018,
      bevelSegments: 2,
    });
    const star = new THREE.Mesh(geom, gemMat);
    star.position.z = 0.0015;
    group.add(star);
  } else if (detail.kind === 'flower_rosette') {
    const petalMat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: 0.42,
      sheen: 0.7,
    });
    const centerMat = new THREE.MeshPhysicalMaterial({
      color: mainColor.clone().multiplyScalar(0.72),
      roughness: 0.35,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 10), petalMat);
      petal.scale.set(1.0, 0.85, 0.42);
      petal.position.set(Math.cos(a) * 0.015, Math.sin(a) * 0.015, 0.005);
      group.add(petal);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 12, 10), centerMat);
    core.scale.set(1, 1, 0.6);
    core.position.z = 0.009;
    group.add(core);
  } else if (detail.kind === 'ribbon_lace') {
    const laceMat = new THREE.MeshPhysicalMaterial({ color: mainColor, roughness: 0.45, sheen: 0.5 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.85, roughness: 0.25 });
    for (let row = 0; row < 4; row++) {
      const y = 0.042 - row * 0.028;
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.TorusGeometry(0.004, 0.0012, 8, 14), eyeMat);
        eye.position.set(side * 0.020, y, 0.003);
        group.add(eye);
      }
      if (row < 3) {
        const barA = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.004, 0.003), laceMat);
        barA.position.set(0, y - 0.014, 0.005);
        barA.rotation.z = 0.56;
        group.add(barA);
        const barB = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.004, 0.003), laceMat);
        barB.position.set(0, y - 0.014, 0.006);
        barB.rotation.z = -0.56;
        group.add(barB);
      }
    }
  } else {
    // epaulette_strap
    const strapColor = isMatchFabric ? new THREE.Color(fabricHex).multiplyScalar(0.88) : mainColor;
    const strapMat = new THREE.MeshPhysicalMaterial({ color: strapColor, roughness: 0.72, sheen: 0.4 });
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.026, 0.006), strapMat);
    strap.position.z = 0.003;
    group.add(strap);
    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.004, 16),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.8, roughness: 0.25 }),
    );
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0.028, 0, 0.007);
    group.add(btn);
  }

  // Highlight active draggable ghost with a crisp SAMMI violet placement halo
  if (isDraft) {
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.032, 0.038, 28),
      new THREE.MeshBasicMaterial({ color: 0x7c3aed, side: THREE.DoubleSide }),
    );
    halo.position.z = 0.007;
    group.add(halo);
  }

  const normal = new THREE.Vector3(detail.nx, detail.ny, detail.nz);
  if (normal.lengthSq() < 0.0001) normal.set(0, 0, 1);
  normal.normalize();

  group.position.set(detail.x, detail.y, detail.z).addScaledVector(normal, 0.0016);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  group.scale.setScalar(detail.scale || 1);

  return group;
}

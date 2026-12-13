import type { ViewId } from '@/shared/schemas/designSpec';
import { AXIS_X, flatten, mirrorX, quadCurve, type Pt } from './geometry';

export type AnchorName = 'neck' | 'chest' | 'chestLeft' | 'waist' | 'hem' | 'center' | 'sleeve';
export interface Anchor {
  x: number;
  y: number;
  rotation?: number;
}

/** A line drawn over the garment (seams, hems, plackets). */
export interface DetailLine {
  points: number[];
  closed?: boolean;
  /** Fill with a slightly darker shade of the garment color (e.g. a sleeve overlapping the body). */
  shade?: boolean;
}

export interface GarmentView {
  polygon: number[];
  details: DetailLine[];
  anchors: Partial<Record<AnchorName, Anchor>>;
}

export interface GarmentTemplate {
  id: string;
  name: string;
  description: string;
  views: Partial<Record<ViewId, GarmentView>>;
}

interface OutlineOptions {
  /** Neckline: curved scoop from the first left point, or a flat top (trousers). */
  neck?: { y: number; depth: number };
}

/**
 * Builds a left/right symmetric outline from the LEFT half, listed from the top (neck or waist)
 * down to the bottom. Points on the center axis end the left half and are not mirrored twice.
 */
function symmetricOutline(left: readonly Pt[], { neck }: OutlineOptions = {}): Pt[] {
  const mirrored = left.filter((p) => p[0] !== AXIS_X).map((p) => mirrorX(p)).reverse();
  const poly: Pt[] = [...left, ...mirrored];
  if (neck) {
    const first = left[0]!;
    const right = mirrorX(first);
    const curve = quadCurve(right, [AXIS_X, neck.y + 2 * neck.depth], first);
    poly.push(...curve.slice(1, -1));
  }
  return poly;
}

const mirrorLine = (pts: readonly Pt[]): Pt[][] => [[...pts], pts.map((p) => mirrorX(p))];
const line = (...groups: Pt[][]): DetailLine[] => groups.map((g) => ({ points: flatten(g) }));

/** Neckband: the neckline curve repeated slightly lower, like a ribbed collar edge. */
function neckBand(first: Pt, depth: number, gap: number): DetailLine {
  const right = mirrorX(first);
  const lowered: Pt = [first[0], first[1] + gap * 0.4];
  const loweredR: Pt = [right[0], right[1] + gap * 0.4];
  return { points: flatten(quadCurve(loweredR, [AXIS_X, first[1] + gap * 0.4 + 2 * (depth + gap)], lowered)) };
}

// ---------- T-shirt (short sleeve) ----------
const teeLeft = (): Pt[] => [[335, 150], [150, 210], [48, 372], [132, 418], [192, 340], [196, 885]];
const teeFront = (): GarmentView => ({
  polygon: flatten(symmetricOutline(teeLeft(), { neck: { y: 150, depth: 70 } })),
  details: [
    neckBand([335, 150], 70, 16),
    ...line(...mirrorLine([[150, 210], [192, 340]]), [[196, 850], [604, 850]], ...mirrorLine([[55, 360], [139, 406]])),
  ],
  anchors: {
    neck: { x: 400, y: 190 }, chest: { x: 400, y: 330 }, chestLeft: { x: 320, y: 330 }, waist: { x: 400, y: 540 },
    hem: { x: 400, y: 830 }, center: { x: 400, y: 520 }, sleeve: { x: 103, y: 378, rotation: 30 },
  },
});
const teeBack = (): GarmentView => ({
  polygon: flatten(symmetricOutline(teeLeft(), { neck: { y: 150, depth: 24 } })),
  details: [
    neckBand([335, 150], 24, 14),
    ...line(...mirrorLine([[150, 210], [192, 340]]), [[196, 850], [604, 850]], ...mirrorLine([[55, 360], [139, 406]])),
  ],
  anchors: {
    neck: { x: 400, y: 170 }, chest: { x: 400, y: 330 }, chestLeft: { x: 320, y: 330 }, waist: { x: 400, y: 540 },
    hem: { x: 400, y: 830 }, center: { x: 400, y: 460 }, sleeve: { x: 103, y: 378, rotation: 30 },
  },
});
const teeSide = (): GarmentView => ({
  polygon: flatten([[355, 150], [440, 168], [468, 300], [458, 560], [470, 882], [322, 882], [312, 560], [300, 300], [322, 190]]),
  details: [
    { points: flatten([[350, 172], [438, 190], [470, 330], [455, 395], [368, 380], [332, 262]]), closed: true, shade: true },
    ...line([[322, 850], [470, 850]]),
  ],
  anchors: { neck: { x: 395, y: 175 }, chest: { x: 392, y: 480 }, chestLeft: { x: 392, y: 480 }, waist: { x: 390, y: 560 }, hem: { x: 396, y: 830 }, center: { x: 392, y: 520 } },
});

// ---------- Long sleeve shirt (button-up) ----------
const shirtLeft = (): Pt[] => [[335, 150], [150, 210], [62, 800], [140, 815], [192, 350], [196, 872], [400, 905]];
const shirtFront = (): GarmentView => ({
  polygon: flatten(symmetricOutline(shirtLeft(), { neck: { y: 150, depth: 40 } })),
  details: [
    ...line([[388, 196], [388, 900]], [[412, 196], [412, 900]], ...mirrorLine([[150, 210], [192, 350]]), ...mirrorLine([[65, 786], [143, 801]])),
  ],
  anchors: {
    neck: { x: 400, y: 192 }, chest: { x: 400, y: 340 }, chestLeft: { x: 318, y: 340 }, waist: { x: 400, y: 560 },
    hem: { x: 400, y: 840 }, center: { x: 400, y: 520 }, sleeve: { x: 101, y: 783, rotation: 11 },
  },
});
const shirtBack = (): GarmentView => ({
  polygon: flatten(symmetricOutline(shirtLeft(), { neck: { y: 150, depth: 22 } })),
  details: [...line([[150, 232], [650, 232]], ...mirrorLine([[150, 210], [192, 350]]), ...mirrorLine([[65, 786], [143, 801]]))],
  anchors: {
    neck: { x: 400, y: 170 }, chest: { x: 400, y: 340 }, chestLeft: { x: 318, y: 340 }, waist: { x: 400, y: 560 },
    hem: { x: 400, y: 840 }, center: { x: 400, y: 460 }, sleeve: { x: 101, y: 783, rotation: 11 },
  },
});

// ---------- Trousers ----------
const trouserLeft = (): Pt[] => [[278, 130], [258, 265], [238, 925], [338, 925], [400, 420]];
const trousersFront = (): GarmentView => ({
  polygon: flatten(symmetricOutline(trouserLeft())),
  details: [...line([[272, 168], [528, 168]], [[400, 168], [400, 335]], [[238, 890], [338, 890]], [[462, 890], [562, 890]])],
  anchors: {
    neck: { x: 400, y: 150 }, chest: { x: 400, y: 250 }, chestLeft: { x: 316, y: 300 }, waist: { x: 400, y: 150 },
    hem: { x: 400, y: 880 }, center: { x: 400, y: 520 },
  },
});
const trousersBack = (): GarmentView => ({
  polygon: flatten(symmetricOutline(trouserLeft())),
  details: [...line([[272, 168], [528, 168]], [[400, 168], [400, 420]], [[238, 890], [338, 890]], [[462, 890], [562, 890]])],
  anchors: {
    neck: { x: 400, y: 150 }, chest: { x: 400, y: 250 }, chestLeft: { x: 330, y: 300 }, waist: { x: 400, y: 150 },
    hem: { x: 400, y: 880 }, center: { x: 400, y: 520 },
  },
});

// ---------- Dress ----------
const dressLeft = (): Pt[] => [[330, 150], [262, 172], [250, 262], [240, 335], [262, 470], [205, 650], [125, 905], [400, 925]];
const dressFront = (): GarmentView => ({
  polygon: flatten(symmetricOutline(dressLeft(), { neck: { y: 150, depth: 70 } })),
  details: [neckBand([330, 150], 70, 14), ...line([[262, 470], [538, 470]], [[128, 885], [672, 885]])],
  anchors: {
    neck: { x: 400, y: 195 }, chest: { x: 400, y: 340 }, chestLeft: { x: 330, y: 340 }, waist: { x: 400, y: 470 },
    hem: { x: 400, y: 840 }, center: { x: 400, y: 560 },
  },
});
const dressBack = (): GarmentView => ({
  polygon: flatten(symmetricOutline(dressLeft(), { neck: { y: 150, depth: 26 } })),
  details: [neckBand([330, 150], 26, 12), ...line([[262, 470], [538, 470]], [[128, 885], [672, 885]], [[400, 180], [400, 470]])],
  anchors: {
    neck: { x: 400, y: 175 }, chest: { x: 400, y: 340 }, chestLeft: { x: 330, y: 340 }, waist: { x: 400, y: 470 },
    hem: { x: 400, y: 840 }, center: { x: 400, y: 560 },
  },
});

// Long-sleeve tee reuses the shirt silhouette with a tee neckline and a straight hem.
const longTeeLeft = (): Pt[] => [[335, 150], [150, 210], [62, 800], [140, 815], [192, 350], [196, 885]];

export const TEMPLATES: readonly GarmentTemplate[] = [
  { id: 'tee', name: 'T-shirt', description: 'Short sleeves. Front, back and side views.', views: { front: teeFront(), back: teeBack(), side: teeSide() } },
  {
    id: 'longsleeve', name: 'Long-sleeve tee', description: 'Long sleeves, crew neck. Front and back.',
    views: {
      front: { ...teeFront(), polygon: flatten(symmetricOutline(longTeeLeft(), { neck: { y: 150, depth: 70 } })), details: [neckBand([335, 150], 70, 16), ...line(...mirrorLine([[150, 210], [192, 350]]), [[196, 850], [604, 850]], ...mirrorLine([[65, 786], [143, 801]]))], anchors: { ...shirtFront().anchors, neck: { x: 400, y: 190 } } },
      back: { ...teeBack(), polygon: flatten(symmetricOutline(longTeeLeft(), { neck: { y: 150, depth: 24 } })), details: [neckBand([335, 150], 24, 14), ...line(...mirrorLine([[150, 210], [192, 350]]), [[196, 850], [604, 850]], ...mirrorLine([[65, 786], [143, 801]]))], anchors: { ...shirtBack().anchors, neck: { x: 400, y: 170 } } },
    },
  },
  { id: 'shirt', name: 'Button-up shirt', description: 'Long sleeves, front placket. Front and back.', views: { front: shirtFront(), back: shirtBack() } },
  { id: 'trousers', name: 'Trousers', description: 'Straight leg. Front and back.', views: { front: trousersFront(), back: trousersBack() } },
  { id: 'dress', name: 'Dress', description: 'Sleeveless A-line. Front and back.', views: { front: dressFront(), back: dressBack() } },
];

export const DEFAULT_TEMPLATE_ID = 'tee';
export const getTemplate = (id: string): GarmentTemplate | undefined => TEMPLATES.find((t) => t.id === id);

const ORDER: readonly ViewId[] = ['front', 'back', 'side'];
export function availableViews(templateId: string): ViewId[] {
  const t = getTemplate(templateId);
  return t ? ORDER.filter((v) => t.views[v] !== undefined) : [];
}

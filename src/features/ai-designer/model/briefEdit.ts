import {
  POCKET_KINDS, POCKET_PLACEMENTS, type BriefPocket, type DesignBrief, type GarmentType,
} from '@/shared/schemas/designBrief';
import { HEX_COLOR } from '@/features/editor/model/color';

/**
 * Manual edits of a brief (Block 4: change single characteristics without asking the AI again).
 * Every function is pure and returns a NEW brief (or the same object when nothing changes). The result always stays
 * valid for DesignBriefSchema. Editing a characteristic never touches the others.
 */

type Patch = Partial<DesignBrief>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const withPatch = (b: DesignBrief, p: Patch): DesignBrief => {
  const next = { ...b, ...p };
  return same(next, b) ? b : next;
};

export const setGarmentType = (b: DesignBrief, type: GarmentType): DesignBrief =>
  b.garment.type === type ? b : { ...b, garment: type === 'other' ? b.garment : { type } };

export function setPrimaryColor(b: DesignBrief, hex: string): DesignBrief {
  if (!HEX_COLOR.test(hex) || hex.toUpperCase() === b.colors.primary.toUpperCase()) return b;
  // The color NAME the AI gave ("burgundy") no longer describes the new color, so it is removed.
  const { primaryName: _name, ...rest } = b.colors;
  return { ...b, colors: { ...rest, primary: hex.toUpperCase() } };
}

export function setSecondaryColor(b: DesignBrief, hex: string | undefined): DesignBrief {
  if (hex !== undefined && !HEX_COLOR.test(hex)) return b;
  const { secondary: _old, ...rest } = b.colors;
  return withPatch(b, { colors: hex === undefined ? rest : { ...rest, secondary: hex.toUpperCase() } });
}

/** Picks a library fabric (e.g. "denim") or clears it. The AI's free-text description no longer applies and is removed. */
export const setFabric = (b: DesignBrief, fabricId: string | undefined): DesignBrief =>
  b.material?.fabricId === fabricId && b.material?.description === undefined ? b : withPatch(b, { material: fabricId === undefined ? undefined : { fabricId } });

export const setCollar = (b: DesignBrief, collar: DesignBrief['collar']): DesignBrief => withPatch(b, { collar });
export const setFit = (b: DesignBrief, fit: DesignBrief['fit']): DesignBrief => withPatch(b, { fit });
export const setLength = (b: DesignBrief, length: DesignBrief['length']): DesignBrief => withPatch(b, { length });
export const setSilhouette = (b: DesignBrief, silhouette: DesignBrief['silhouette']): DesignBrief => withPatch(b, { silhouette });

export function setSleeveLength(b: DesignBrief, length: NonNullable<DesignBrief['sleeves']>['length']): DesignBrief {
  return withPatch(b, { sleeves: { ...b.sleeves, length } });
}
export function setCuffs(b: DesignBrief, cuffs: boolean): DesignBrief {
  return withPatch(b, { sleeves: { ...b.sleeves, cuffs } });
}

export function setClosure(b: DesignBrief, type: NonNullable<DesignBrief['closure']>['type'], count?: number): DesignBrief {
  const keepCount = type === 'buttons' || type === 'snaps';
  const n = keepCount ? Math.max(0, Math.min(12, Math.round(count ?? b.closure?.count ?? 5))) : undefined;
  return withPatch(b, { closure: { type, ...(n !== undefined ? { count: n } : {}) } });
}

export const MAX_POCKETS = 6;

export function addPocket(b: DesignBrief, kind: BriefPocket['kind'] = POCKET_KINDS[0], placement: BriefPocket['placement'] = POCKET_PLACEMENTS[0]): DesignBrief {
  if (b.pockets.length >= MAX_POCKETS) return b;
  return { ...b, pockets: [...b.pockets, { kind, placement }] };
}
export const removePocket = (b: DesignBrief, index: number): DesignBrief =>
  index < 0 || index >= b.pockets.length ? b : { ...b, pockets: b.pockets.filter((_, i) => i !== index) };

export const removeDetail = (b: DesignBrief, index: number): DesignBrief =>
  index < 0 || index >= b.details.length ? b : { ...b, details: b.details.filter((_, i) => i !== index) };

/** Plain-language list of what the brief specifies, for the "what the AI understood" summary. */
export function describeBrief(b: DesignBrief): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [
    { label: 'Garment', value: b.garment.type === 'other' ? (b.garment.customName ?? 'other') : b.garment.type },
    { label: 'Color', value: `${b.colors.primaryName ? `${b.colors.primaryName} ` : ''}${b.colors.primary}` },
  ];
  const opt = (label: string, v: string | undefined) => { if (v) rows.push({ label, value: v }); };
  opt('Fit', b.fit); opt('Silhouette', b.silhouette); opt('Length', b.length);
  opt('Fabric', b.material?.fabricId ?? b.material?.description);
  opt('Neckline', b.neckline); opt('Collar', b.collar);
  opt('Sleeves', [b.sleeves?.length, b.sleeves?.style, b.sleeves?.cuffs ? 'cuffs' : undefined].filter(Boolean).join(', ') || undefined);
  opt('Pockets', b.pockets.length ? b.pockets.map((p) => `${p.kind} (${p.placement})`).join(', ') : undefined);
  opt('Closure', b.closure && b.closure.type !== 'none' ? `${b.closure.type}${b.closure.count ? ` ×${b.closure.count}` : ''}` : undefined);
  opt('Pattern', b.pattern && b.pattern.type !== 'solid' ? b.pattern.type : undefined);
  opt('Details', b.details.length ? b.details.map((d) => d.description).join('; ') : undefined);
  opt('Style', b.style.length ? b.style.join(', ') : undefined);
  return rows;
}

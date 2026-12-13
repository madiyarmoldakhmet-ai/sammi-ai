import { z } from 'zod';
import { HexColorSchema } from './designSpec.js';

/**
 * DesignBrief v1 (Stage 7): the SEMANTIC description of a garment that the AI Designer produces from free text.
 *
 *   user text --(AI interpret)--> DesignBrief --(briefToDesignSpec, deterministic)--> DesignSpec v1 --> Stage 5 editor
 *                                      \\--(buildImagePrompt, deterministic)--> image model --> stored visual
 *
 * It does NOT replace DesignSpec v1 (the editor's geometry: template, base, placed elements). DesignSpec v1 is unchanged,
 * so Stage 5, saved designs and the `designs` table keep working. The brief is what the AI understood; the spec is what
 * the 2D editor can draw. Whatever the editor cannot represent is reported, never silently dropped (see briefToSpec).
 *
 * This file imports only zod and designSpec.ts (no path aliases), so the Vercel functions can import it by relative path.
 * Model output is untrusted: optional enums use `.catch(undefined)`, so one unknown word from the model drops THAT field
 * instead of failing the whole answer, and the UI then shows the field as "not specified".
 */

export const DESIGN_BRIEF_VERSION = 1 as const;

export const GARMENT_TYPES = ['tshirt', 'longsleeve', 'shirt', 'trousers', 'dress', 'hoodie', 'sweater', 'jacket', 'coat', 'skirt', 'shorts', 'other'] as const;
export const FITS = ['slim', 'regular', 'relaxed', 'oversized'] as const;
export const SILHOUETTES = ['straight', 'fitted', 'a-line', 'boxy', 'flared', 'tapered', 'wrap'] as const;
export const LENGTHS = ['cropped', 'short', 'regular', 'long', 'maxi'] as const;
export const NECKLINES = ['crew', 'v-neck', 'scoop', 'boat', 'turtleneck', 'square', 'none'] as const;
export const COLLARS = ['none', 'shirt', 'mandarin', 'round', 'hood'] as const;
export const SLEEVE_LENGTHS = ['sleeveless', 'short', 'three-quarter', 'long'] as const;
export const SLEEVE_STYLES = ['set-in', 'raglan', 'puff', 'bell', 'cap', 'dropped'] as const;
export const POCKET_KINDS = ['patch', 'flap', 'welt'] as const;
export const POCKET_PLACEMENTS = ['chest-left', 'chest-right', 'hip-left', 'hip-right', 'back'] as const;
export const CLOSURES = ['none', 'buttons', 'zipper', 'snaps', 'lace-up'] as const;
export const PATTERNS = ['solid', 'stripes', 'checks', 'floral', 'polka-dots', 'graphic', 'other'] as const;
export const DETAIL_PLACEMENTS = ['chest', 'center', 'hem', 'back', 'sleeve'] as const;
export const ASSET_SOURCES = ['builtin', 'user'] as const;

export type GarmentType = (typeof GARMENT_TYPES)[number];
export type PocketKind = (typeof POCKET_KINDS)[number];
export type PocketPlacement = (typeof POCKET_PLACEMENTS)[number];

/** Optional enum that becomes `undefined` (not an error) when the value is not one of the known words. */
const soft = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values).optional().catch(undefined);
const short = (max: number) => z.string().trim().min(1).max(max);

export const BriefPocketSchema = z.object({
  kind: z.enum(POCKET_KINDS).catch('patch'),
  placement: z.enum(POCKET_PLACEMENTS).catch('chest-left'),
  color: HexColorSchema.optional().catch(undefined),
});
export type BriefPocket = z.infer<typeof BriefPocketSchema>;

export const BriefDetailSchema = z.object({
  /** Plain-language description; always used in the image prompt even when the editor cannot draw it. */
  description: short(160),
  /** Asset-library id ("part:print/star") when the detail matches a library part. Resolved through the asset registry. */
  libraryId: z.string().trim().max(80).optional().catch(undefined),
  color: HexColorSchema.optional().catch(undefined),
  text: z.string().trim().min(1).max(40).optional().catch(undefined),
  placement: soft(DETAIL_PLACEMENTS),
});
export type BriefDetail = z.infer<typeof BriefDetailSchema>;

export const BriefAssetRefSchema = z.object({
  /** Library item id ("part:...", "fabric:...") for built-in assets, or the asset id (uuid) of a user asset (Stage 6.2). */
  id: z.string().trim().min(1).max(80),
  source: z.enum(ASSET_SOURCES),
  role: z.string().trim().max(30).optional().catch(undefined),
});
export type BriefAssetRef = z.infer<typeof BriefAssetRefSchema>;

export const DesignBriefSchema = z.object({
  schemaVersion: z.literal(DESIGN_BRIEF_VERSION),
  /** One-sentence summary in the user's own language. */
  summary: short(200),
  /** Language the user wrote in (BCP-47 style, e.g. "ru", "en", "kk"). Informational. */
  language: z.string().trim().min(2).max(12).catch('en'),
  garment: z.object({
    type: z.enum(GARMENT_TYPES).catch('other'),
    /** Name given by the user when `type` is "other" (e.g. "kimono"). */
    customName: z.string().trim().min(1).max(40).optional().catch(undefined),
  }),
  fit: soft(FITS),
  silhouette: soft(SILHOUETTES),
  length: soft(LENGTHS),
  colors: z.object({
    primary: HexColorSchema,
    primaryName: z.string().trim().min(1).max(40).optional().catch(undefined),
    secondary: HexColorSchema.optional().catch(undefined),
    accent: HexColorSchema.optional().catch(undefined),
  }),
  material: z
    .object({
      /** Fabric id from the library ("fabric:denim" is written as plain "denim" here, matching the editor's materialId). */
      fabricId: z.string().trim().min(1).max(30).optional().catch(undefined),
      description: z.string().trim().min(1).max(80).optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
  neckline: soft(NECKLINES),
  collar: soft(COLLARS),
  sleeves: z
    .object({ length: soft(SLEEVE_LENGTHS), style: soft(SLEEVE_STYLES), cuffs: z.boolean().optional().catch(undefined) })
    .optional()
    .catch(undefined),
  pockets: z.array(BriefPocketSchema).max(6).catch([]),
  closure: z
    .object({ type: z.enum(CLOSURES).catch('none'), count: z.number().int().min(0).max(12).optional().catch(undefined) })
    .optional()
    .catch(undefined),
  pattern: z.object({ type: z.enum(PATTERNS).catch('other'), description: z.string().trim().min(1).max(100).optional().catch(undefined) }).optional().catch(undefined),
  details: z.array(BriefDetailSchema).max(8).catch([]),
  style: z.array(short(30)).max(6).catch([]),
  assetRefs: z.array(BriefAssetRefSchema).max(6).catch([]),
  notes: z.string().trim().min(1).max(300).optional().catch(undefined),
});
export type DesignBrief = z.infer<typeof DesignBriefSchema>;

/** Human-readable name of the garment, including the user's own word for "other". */
export function garmentLabel(b: Pick<DesignBrief, 'garment'>): string {
  if (b.garment.type === 'other') return b.garment.customName ?? 'garment';
  return { tshirt: 't-shirt', longsleeve: 'long-sleeve tee', shirt: 'button-up shirt', trousers: 'trousers', dress: 'dress', hoodie: 'hoodie', sweater: 'sweater', jacket: 'jacket', coat: 'coat', skirt: 'skirt', shorts: 'shorts' }[b.garment.type];
}

import { z } from 'zod';

/**
 * DesignSpec v1: the single source of truth for a design.
 * The Konva canvas renders from it; manual edits and AI patches both change it.
 * Coordinates are normalized (0..1) relative to each view's canvas, so a design renders identically
 * at any screen size. For an element, x and y are the TOP-LEFT of its unrotated box; width and height are
 * fractions of the canvas; rotation (degrees, clockwise) is about the box center.
 */

export const DESIGN_SPEC_VERSION = 1 as const;

export const VIEW_IDS = ['front', 'back', 'side'] as const;
export const ViewIdSchema = z.enum(VIEW_IDS);
export type ViewId = z.infer<typeof ViewIdSchema>;

export const COMPONENT_KINDS = [
  'pocket',
  'zipper',
  'button',
  'collar',
  'sleeve',
  'hood',
  'cuff',
  'belt',
  'buckle',
  'lace',
  'patch',
  'embroidery',
  'logo',
  'print',
  'insert',
  'seam',
  'slit',
  'lining',
  'decor',
] as const;
export const ComponentKindSchema = z.enum(COMPONENT_KINDS);
export type ComponentKind = z.infer<typeof ComponentKindSchema>;

export const HexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use a 6-digit hex color like #7C3AED');

export const ElementSchema = z.object({
  id: z.string().min(1),
  kind: ComponentKindSchema,
  variant: z.string().min(1),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().gt(0).max(1),
  height: z.number().gt(0).max(1),
  rotation: z.number().min(-360).max(360).default(0),
  zIndex: z.number().int().default(0),
  color: HexColorSchema.optional(),
  materialId: z.string().min(1).optional(),
  assetId: z.string().uuid().optional(),
  /** Text content for kind 'logo' / variant 'text'. */
  text: z.string().max(40).optional(),
  locked: z.boolean().default(false),
  visible: z.boolean().default(true),
});
export type DesignElement = z.infer<typeof ElementSchema>;

export const ViewSchema = z.object({
  elements: z.array(ElementSchema).max(200),
});

export const DesignSpecSchema = z
  .object({
    schemaVersion: z.literal(DESIGN_SPEC_VERSION),
    templateId: z.string().min(1),
    base: z.object({
      color: HexColorSchema,
      materialId: z.string().min(1).optional(),
    }),
    views: z.object({ front: ViewSchema, back: ViewSchema, side: ViewSchema }),
  })
  .superRefine((spec, ctx) => {
    const seen = new Set<string>();
    for (const view of VIEW_IDS) {
      spec.views[view].elements.forEach((el, index) => {
        if (seen.has(el.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate element id "${el.id}"`,
            path: ['views', view, 'elements', index, 'id'],
          });
        }
        seen.add(el.id);
      });
    }
  });

export type DesignSpec = z.infer<typeof DesignSpecSchema>;

export function createEmptyDesignSpec(templateId: string, baseColor = '#FFFFFF'): DesignSpec {
  return {
    schemaVersion: DESIGN_SPEC_VERSION,
    templateId,
    base: { color: baseColor },
    views: { front: { elements: [] }, back: { elements: [] }, side: { elements: [] } },
  };
}

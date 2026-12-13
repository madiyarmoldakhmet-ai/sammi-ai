import { z } from 'zod';
import type { DesignSpec, ViewId } from '@/shared/schemas/designSpec';
import { allowedParts } from '../model/catalog';
import { MATERIALS } from '../model/materials';

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const unit = z.number().min(0).max(1);

export const SuggestionChangeSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('setBase'), color: hex.optional(), materialId: z.string().max(30).optional() }),
  z.object({
    op: z.literal('add'), view: z.enum(['front', 'back', 'side']), kind: z.string().max(30), variant: z.string().max(30),
    x: unit.optional(), y: unit.optional(), width: z.number().gt(0).max(1).optional(), height: z.number().gt(0).max(1).optional(),
    color: hex.optional(), text: z.string().max(40).optional(),
  }),
  z.object({
    op: z.literal('update'), id: z.string().max(80), color: hex.optional(), x: unit.optional(), y: unit.optional(),
    width: z.number().gt(0).max(1).optional(), height: z.number().gt(0).max(1).optional(), rotation: z.number().min(-360).max(360).optional(), text: z.string().max(40).optional(),
  }),
  z.object({ op: z.literal('remove'), id: z.string().max(80) }),
]);
export type SuggestionChange = z.infer<typeof SuggestionChangeSchema>;

export const SuggestionSchema = z.object({
  title: z.string().min(1).max(120),
  rationale: z.string().max(600),
  changes: z.array(SuggestionChangeSchema).max(8),
});
export type Suggestion = z.infer<typeof SuggestionSchema>;

export const SuggestResponseSchema = z.object({ suggestions: z.array(SuggestionSchema).max(4) });
export const AiStatusSchema = z.object({
  configured: z.boolean(),
  features: z.object({ suggestions: z.boolean(), interpretation: z.boolean(), visualization: z.boolean() }),
});
export type AiStatus = z.infer<typeof AiStatusSchema>;

export interface SuggestRequestBody {
  request: string;
  view: ViewId;
  selectedIds: string[];
  spec: {
    templateId: string;
    base: { color: string; materialId?: string };
    views: Record<string, { elements: Record<string, unknown>[] }>;
  };
  allowed: Record<string, string[]>;
  materials: string[];
}

/** Compact description of the design for the model: only what it needs, never ids of other users or secrets. */
export function buildSuggestRequest(spec: DesignSpec, view: ViewId, selectedIds: string[], request: string): SuggestRequestBody {
  const views: SuggestRequestBody['spec']['views'] = {};
  for (const v of ['front', 'back', 'side'] as const) {
    views[v] = {
      elements: spec.views[v].elements.slice(0, 100).map((e) => ({
        id: e.id, kind: e.kind, variant: e.variant, x: round(e.x), y: round(e.y), width: round(e.width), height: round(e.height),
        rotation: Math.round(e.rotation), ...(e.color ? { color: e.color } : {}), ...(e.text ? { text: e.text } : {}),
      })),
    };
  }
  return {
    request: request.trim().slice(0, 500), view, selectedIds: selectedIds.slice(0, 20),
    spec: { templateId: spec.templateId, base: { color: spec.base.color, ...(spec.base.materialId ? { materialId: spec.base.materialId } : {}) }, views },
    allowed: allowedParts(), materials: MATERIALS.map((m) => m.id),
  };
}
const round = (n: number) => Math.round(n * 1000) / 1000;

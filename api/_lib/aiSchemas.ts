import { z } from 'zod';

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const unit = z.number().min(0).max(1);
const view = z.enum(['front', 'back', 'side']);

const CompactElement = z.object({
  id: z.string().max(80), kind: z.string().max(30), variant: z.string().max(30),
  x: z.number(), y: z.number(), width: z.number(), height: z.number(), rotation: z.number().optional(),
  color: z.string().max(7).optional(), text: z.string().max(40).optional(),
});

export const SuggestRequestSchema = z.object({
  request: z.string().trim().max(500).default(''),
  view,
  selectedIds: z.array(z.string().max(80)).max(20),
  spec: z.object({
    templateId: z.string().max(60),
    base: z.object({ color: z.string().max(7), materialId: z.string().max(30).optional() }),
    views: z.record(view, z.object({ elements: z.array(CompactElement).max(100) })),
  }),
  allowed: z.record(z.string().max(30), z.array(z.string().max(30)).max(30)).refine((o) => Object.keys(o).length <= 30, 'too many kinds'),
  materials: z.array(z.string().max(30)).max(20),
});
export type SuggestRequest = z.infer<typeof SuggestRequestSchema>;

// Model output is untrusted: validated strictly before it is returned to the browser.
const Change = z.discriminatedUnion('op', [
  z.object({ op: z.literal('setBase'), color: hex.optional(), materialId: z.string().max(30).optional() }),
  z.object({
    op: z.literal('add'), view, kind: z.string().max(30), variant: z.string().max(30),
    x: unit.optional(), y: unit.optional(), width: z.number().gt(0).max(1).optional(), height: z.number().gt(0).max(1).optional(),
    color: hex.optional(), text: z.string().max(40).optional(),
  }),
  z.object({
    op: z.literal('update'), id: z.string().max(80), color: hex.optional(), x: unit.optional(), y: unit.optional(),
    width: z.number().gt(0).max(1).optional(), height: z.number().gt(0).max(1).optional(), rotation: z.number().min(-360).max(360).optional(), text: z.string().max(40).optional(),
  }),
  z.object({ op: z.literal('remove'), id: z.string().max(80) }),
]);

export const SuggestResponseSchema = z.object({
  suggestions: z.array(z.object({ title: z.string().min(1).max(120), rationale: z.string().max(600), changes: z.array(Change).max(8) })).max(4),
});
export type SuggestResponse = z.infer<typeof SuggestResponseSchema>;

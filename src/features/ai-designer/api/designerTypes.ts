import { z } from 'zod';
import { DesignBriefSchema, type DesignBrief } from '@/shared/schemas/designBrief';
import { listAssets, type DesignerAsset } from '../assets/assetRegistry';

/**
 * Browser-side copies of the Stage 7 API shapes. They must stay identical to api/_lib/designerSchemas.ts; a contract test
 * (designerContract.test.ts) feeds the same payloads to both and fails if they disagree.
 */
export const GenerationSchema = z.object({
  id: z.string().uuid(),
  imagePath: z.string(),
  imageUrl: z.string().url(),
  imageUrlExpiresAt: z.string(),
  provider: z.string(),
  model: z.string(),
  imagePrompt: z.string(),
  createdAt: z.string(),
});
export type Generation = z.infer<typeof GenerationSchema>;

export const InterpretResponseSchema = z.object({ brief: DesignBriefSchema });
export const VisualizeResponseSchema = z.object({ generation: GenerationSchema });

export const DesignerStatusSchema = z.object({
  configured: z.boolean(),
  features: z.object({ suggestions: z.boolean(), interpretation: z.boolean(), visualization: z.boolean() }),
});
export type DesignerStatus = z.infer<typeof DesignerStatusSchema>;

export interface InterpretRequestBody {
  prompt: string;
  previousBrief?: DesignBrief;
  libraryItems: DesignerAsset[];
}

export const MAX_PROMPT = 1000;
export const MAX_LIBRARY_ITEMS = 120;

/** Request for the interpretation route. `assets` come from the asset registry (built-in library + any registered provider). */
export function buildInterpretRequest(prompt: string, previousBrief: DesignBrief | null, assets: readonly DesignerAsset[] = listAssets()): InterpretRequestBody {
  return {
    prompt: prompt.trim().slice(0, MAX_PROMPT),
    ...(previousBrief ? { previousBrief } : {}),
    libraryItems: assets.slice(0, MAX_LIBRARY_ITEMS).map((a) => ({ id: a.id, name: a.name.slice(0, 60), type: a.type, source: a.source })),
  };
}

export interface VisualizeRequestBody {
  brief: DesignBrief;
  designId?: string;
  prompt?: string;
}

import { z } from 'zod';
import { DesignBriefSchema } from '../../src/shared/schemas/designBrief.js';

/**
 * Request/response shapes of the Stage 7 routes (POST /api/ai/interpret and POST /api/ai/visualize).
 * The browser builds `libraryItems` from the asset registry (built-in Stage 6.1 library now; user assets of Stage 6.2 later),
 * so the server never needs to know where an asset comes from.
 */
export const LibraryItemRefSchema = z.object({
  id: z.string().max(80),
  name: z.string().max(60),
  /** 'image' = an uploaded picture (Stage 6.2 user asset), placed as a print/logo element that carries `assetId`. */
  type: z.enum(['part', 'fabric', 'image']),
  source: z.enum(['builtin', 'user']),
});
export type LibraryItemRef = z.infer<typeof LibraryItemRefSchema>;

export const InterpretRequestSchema = z.object({
  /** What the user typed (any language). When `previousBrief` is present this is the refinement instruction. */
  prompt: z.string().trim().min(1).max(1000),
  previousBrief: DesignBriefSchema.optional(),
  libraryItems: z.array(LibraryItemRefSchema).max(120),
});
export type InterpretRequest = z.infer<typeof InterpretRequestSchema>;

export const InterpretResponseSchema = z.object({ brief: DesignBriefSchema });

export const VisualizeRequestSchema = z.object({
  brief: DesignBriefSchema,
  /** Optional link to a saved design (must be the caller's own; enforced by the database policy). */
  designId: z.string().uuid().optional(),
  /** The user's original wording, stored with the generation for history. */
  prompt: z.string().trim().max(1000).optional(),
});
export type VisualizeRequest = z.infer<typeof VisualizeRequestSchema>;

export const GenerationSchema = z.object({
  id: z.string().uuid(),
  imagePath: z.string(),
  imageUrl: z.string().url(),
  /** ISO time after which imageUrl stops working; request a new signed URL then. */
  imageUrlExpiresAt: z.string(),
  provider: z.string(),
  model: z.string(),
  /** The exact text sent to the image model (shown to the user for transparency). */
  imagePrompt: z.string(),
  createdAt: z.string(),
});
export type Generation = z.infer<typeof GenerationSchema>;
export const VisualizeResponseSchema = z.object({ generation: GenerationSchema });

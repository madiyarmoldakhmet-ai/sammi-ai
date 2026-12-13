import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DesignBriefSchema, type DesignBrief } from '../../src/shared/schemas/designBrief.js';
import { extractJson } from './aiPrompt.js';
import type { AiProvider } from './aiProvider.js';
import { buildImagePrompt, buildInterpretPrompt } from './designerPrompt.js';
import type { Generation, InterpretRequest, LibraryItemRef, VisualizeRequest } from './designerSchemas.js';
import { ApiError } from './errors.js';
import type { ImageProvider } from './imageProvider.js';

export const VISUAL_BUCKET = 'ai-visuals';
export const SIGNED_URL_SECONDS = 3600;

/**
 * Model output is untrusted. Whatever points at the asset library must really exist in the list the browser sent:
 * unknown fabric ids, library ids and asset references are removed (the plain-language descriptions stay).
 */
export function sanitizeBrief(brief: DesignBrief, items: readonly LibraryItemRef[]): DesignBrief {
  const byId = new Map(items.map((i) => [i.id, i]));
  const fabricOk = (id: string) => byId.get(`fabric:${id}`)?.type === 'fabric';
  const material = brief.material ? { ...brief.material } : undefined;
  if (material?.fabricId !== undefined && !fabricOk(material.fabricId)) delete material.fabricId;
  return {
    ...brief,
    material: material && (material.fabricId !== undefined || material.description !== undefined) ? material : undefined,
    details: brief.details.map((d) => {
      if (d.libraryId === undefined || byId.get(d.libraryId)?.type === 'part') return d;
      const { libraryId: _removed, ...rest } = d;
      return rest;
    }),
    assetRefs: brief.assetRefs.filter((r) => byId.get(r.id)?.source === r.source),
  };
}

/** Free text (any language) -> validated DesignBrief, through the text model. Throws ApiError, never returns invented output. */
export async function interpretBrief(req: InterpretRequest, provider: AiProvider): Promise<DesignBrief> {
  const { system, user } = buildInterpretPrompt(req);
  const text = await provider.complete({ system, user, maxTokens: 1800 });
  const parsed = DesignBriefSchema.safeParse(extractJson(text));
  if (!parsed.success) throw new ApiError(502, 'ai_bad_output', 'The AI returned an unusable answer. Try again.');
  return sanitizeBrief(parsed.data, req.libraryItems);
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;

/**
 * Brief -> real image from the image model -> private Storage -> `ai_generations` row -> short-lived signed URL.
 * Everything runs as the signed-in user (RLS applies to the table and to the bucket). If saving the row fails after the
 * upload, the uploaded file is removed again so no orphan images are left behind.
 */
export async function createGeneration(client: SupabaseClient, userId: string, req: VisualizeRequest, provider: ImageProvider, now = Date.now()): Promise<Generation> {
  const imagePrompt = buildImagePrompt(req.brief);
  const image = await provider.generate({ prompt: imagePrompt });

  const id = randomUUID();
  const path = `${userId}/${id}.${EXT[image.mime]}`;
  const bucket = client.storage.from(VISUAL_BUCKET);

  const up = await bucket.upload(path, image.bytes, { contentType: image.mime, upsert: false });
  if (up.error) {
    console.error('Visual upload failed:', up.error.message);
    throw new ApiError(500, 'storage_failed', 'The image was created but could not be saved. Try again.');
  }

  const { data, error } = await client
    .from('ai_generations')
    .insert({ id, design_id: req.designId ?? null, prompt: req.prompt ?? null, brief: req.brief, image_path: path, provider: provider.name, model: provider.model })
    .select('created_at')
    .single();
  if (error || !data) {
    console.error('Generation record failed:', error?.code, error?.message);
    await bucket.remove([path]).catch(() => undefined);
    // 42501 = row-level security refused the insert (for example a design id that is not the caller's).
    if (error?.code === '42501') throw new ApiError(400, 'invalid_design', 'That design does not exist or is not yours.');
    throw new ApiError(500, 'storage_failed', 'The image was created but could not be saved. Try again.');
  }

  const signed = await bucket.createSignedUrl(path, SIGNED_URL_SECONDS);
  if (signed.error || !signed.data?.signedUrl) {
    console.error('Signed URL failed:', signed.error?.message);
    throw new ApiError(500, 'storage_failed', 'The image was saved but could not be opened. Reload and try again.');
  }
  return {
    id, imagePath: path, imageUrl: signed.data.signedUrl, imageUrlExpiresAt: new Date(now + SIGNED_URL_SECONDS * 1000).toISOString(),
    provider: provider.name, model: provider.model, imagePrompt, createdAt: String((data as { created_at: unknown }).created_at),
  };
}

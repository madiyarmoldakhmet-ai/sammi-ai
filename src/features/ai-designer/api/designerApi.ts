import { z } from 'zod';
import { apiFetch } from '@/shared/lib/apiClient';
import { supabase } from '@/shared/lib/supabase';
import { DesignBriefSchema, type DesignBrief } from '@/shared/schemas/designBrief';
import {
  DesignerStatusSchema, InterpretResponseSchema, VisualizeResponseSchema,
  type Generation, type InterpretRequestBody, type VisualizeRequestBody,
} from './designerTypes';

export const fetchDesignerStatus = () => apiFetch('/ai/status', DesignerStatusSchema);

/** Real model call on the server. `signal` lets the user cancel waiting. */
export const interpretDescription = (body: InterpretRequestBody, signal?: AbortSignal) =>
  apiFetch('/ai/interpret', InterpretResponseSchema, { method: 'POST', body: JSON.stringify(body), ...(signal ? { signal } : {}) }).then((r) => r.brief);

export const generateVisual = (body: VisualizeRequestBody, signal?: AbortSignal) =>
  apiFetch('/ai/visualize', VisualizeResponseSchema, { method: 'POST', body: JSON.stringify(body), ...(signal ? { signal } : {}) }).then((r) => r.generation);

// ---------- saved generations (read directly through RLS, like designs) ----------

const BUCKET = 'ai-visuals';
const URL_SECONDS = 3600;

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export interface SavedGeneration {
  id: string;
  brief: DesignBrief;
  prompt: string | null;
  imagePath: string;
  designId: string | null;
  createdAt: string;
  imageUrl: string;
}

const RowSchema = z.object({
  id: z.string().uuid(),
  brief: z.unknown(),
  prompt: z.string().nullable(),
  image_path: z.string(),
  design_id: z.string().uuid().nullable(),
  created_at: z.string(),
});

export async function signedImageUrl(path: string): Promise<string> {
  const { data, error } = await client().storage.from(BUCKET).createSignedUrl(path, URL_SECONDS);
  if (error || !data?.signedUrl) throw new Error('Could not open this image.');
  return data.signedUrl;
}

/** Latest generations of the signed-in user. Rows with an unreadable brief or without a reachable image are skipped. */
export async function listGenerations(limit = 12): Promise<{ items: SavedGeneration[]; skipped: number }> {
  const { data, error } = await client().from('ai_generations').select('id, brief, prompt, image_path, design_id, created_at').order('created_at', { ascending: false }).limit(limit);
  if (error) {
    console.error('Generation list failed:', error.message);
    throw new Error('Could not load your earlier visuals.');
  }
  const rows: unknown[] = Array.isArray(data) ? data : [];
  const parsed = rows.flatMap((r) => {
    const row = RowSchema.safeParse(r);
    const brief = row.success ? DesignBriefSchema.safeParse(row.data.brief) : null;
    return row.success && brief?.success ? [{ row: row.data, brief: brief.data }] : [];
  });
  const items = await Promise.all(parsed.map(async ({ row, brief }): Promise<SavedGeneration | null> => {
    try {
      return { id: row.id, brief, prompt: row.prompt, imagePath: row.image_path, designId: row.design_id, createdAt: row.created_at, imageUrl: await signedImageUrl(row.image_path) };
    } catch {
      return null;
    }
  }));
  const ok = items.flatMap((i) => (i ? [i] : []));
  return { items: ok, skipped: rows.length - ok.length };
}

/** Attaches a generation to a saved design (the only column a generation allows to change). */
export async function linkGenerationToDesign(generationId: string, designId: string): Promise<void> {
  const { error } = await client().from('ai_generations').update({ design_id: designId }).eq('id', generationId);
  if (error) {
    console.error('Generation link failed:', error.message);
    throw new Error('The design was saved, but the visual could not be attached to it.');
  }
}

export type { Generation };

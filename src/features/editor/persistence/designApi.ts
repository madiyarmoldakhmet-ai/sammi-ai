import { supabase } from '@/shared/lib/supabase';
import type { DesignSpec } from '@/shared/schemas/designSpec';
import {
  DESIGN_MAX_PER_USER, DesignConflictError, DesignGoneError, DesignLimitError, copyTitle, isDesignLimitError, validateTitle, type DesignServerState,
} from './designManagement';
import { parseDesignRow, type SavedDesign } from './designRows';

const COLUMNS = 'id, title, template_id, spec, created_at, updated_at, revision';

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export interface DesignList {
  designs: SavedDesign[];
  /** Rows that could not be read (corrupt or from an unsupported version). */
  unreadable: number;
}

export async function listDesigns(): Promise<DesignList> {
  const { data, error } = await client().from('designs').select(COLUMNS).order('updated_at', { ascending: false }).limit(DESIGN_MAX_PER_USER);
  if (error) {
    console.error('Design list failed:', error.message);
    throw new Error('Could not load your designs.');
  }
  const rows: unknown[] = Array.isArray(data) ? data : [];
  const designs = rows.flatMap((r) => {
    const d = parseDesignRow(r);
    return d ? [d] : [];
  });
  return { designs, unreadable: rows.length - designs.length };
}

export async function getDesign(id: string): Promise<SavedDesign> {
  const { data, error } = await client().from('designs').select(COLUMNS).eq('id', id).maybeSingle();
  if (error) {
    console.error('Design load failed:', error.message);
    throw new Error('Could not open this design.');
  }
  if (!data) throw new Error('This design does not exist or is not yours.');
  const design = parseDesignRow(data);
  if (!design) throw new Error('This design uses an unsupported format and cannot be opened.');
  return design;
}

export async function createDesign(ownerId: string, title: string, spec: DesignSpec): Promise<string> {
  const { data, error } = await client().from('designs').insert({ owner_id: ownerId, title, template_id: spec.templateId, spec }).select('id').single();
  if (isDesignLimitError(error)) throw new DesignLimitError();
  if (error || !data) {
    console.error('Design create failed:', error?.code, error?.message);
    throw new Error('Could not save your design. Please try again.');
  }
  return String((data as { id: unknown }).id);
}

/**
 * Saves a design. With `expectedRevision` the update only succeeds if nobody changed the row since this editor read it
 * (the server raises `revision` on every update). Resolves with the new revision.
 * Throws DesignConflictError when the row changed elsewhere and DesignGoneError when it no longer exists.
 */
export async function updateDesign(id: string, title: string, spec: DesignSpec, expectedRevision: number | null = null): Promise<number> {
  let q = client().from('designs').update({ title, template_id: spec.templateId, spec }).eq('id', id);
  if (expectedRevision !== null) q = q.eq('revision', expectedRevision);
  const { data, error } = await q.select('id, revision');
  if (error) {
    console.error('Design update failed:', error.code, error.message);
    throw new Error('Could not save your design. Please try again.');
  }
  const row = Array.isArray(data) ? (data[0] as { revision?: unknown } | undefined) : undefined;
  if (row) return typeof row.revision === 'number' ? row.revision : (expectedRevision ?? 1) + 1;
  // Nothing was updated: either the row is gone, or it has a different revision.
  const { data: still, error: probeError } = await client().from('designs').select('id').eq('id', id).maybeSingle();
  if (probeError) throw new Error('Could not save your design. Please try again.');
  throw still ? new DesignConflictError() : new DesignGoneError();
}

/** What the server holds for a design now (used to settle a save whose answer was lost). null: it does not exist or is not yours. */
export async function readDesignState(id: string): Promise<DesignServerState | null> {
  const { data, error } = await client().from('designs').select('revision, title, spec').eq('id', id).maybeSingle();
  if (error) {
    console.error('Design read failed:', error.code, error.message);
    throw new Error('Could not check your design on the server. Please try again.');
  }
  if (!data) return null;
  const r = data as { revision?: unknown; title?: unknown; spec?: unknown };
  return { revision: typeof r.revision === 'number' ? r.revision : 1, title: typeof r.title === 'string' ? r.title : '', spec: r.spec };
}

/** Renames a design without touching its content. */
export async function renameDesign(id: string, rawTitle: string): Promise<string> {
  const v = validateTitle(rawTitle);
  if (!v.ok) throw new Error(v.message);
  const { data, error } = await client().from('designs').update({ title: v.title }).eq('id', id).select('id');
  if (error) {
    console.error('Design rename failed:', error.code, error.message);
    throw new Error('Could not rename this design.');
  }
  if (!Array.isArray(data) || data.length === 0) throw new Error('This design no longer exists or is not yours.');
  return v.title;
}

/** Makes an independent copy ("Copy of ..."). The original is only read. Returns the new design's id. */
export async function duplicateDesign(ownerId: string, id: string): Promise<string> {
  const original = await getDesign(id);
  return createDesign(ownerId, copyTitle(original.title), original.spec);
}

/** Saved designs of the signed-in user that use an uploaded image (RLS limits the search to the caller's own designs). */
export async function listDesignsUsingAsset(assetId: string): Promise<{ id: string; title: string }[]> {
  const { data, error } = await client().rpc('designs_using_asset', { p_asset: assetId });
  if (error) {
    console.error('Asset usage check failed:', error.code, error.message);
    throw new Error('Could not check which designs use this image.');
  }
  const rows: unknown[] = Array.isArray(data) ? data : [];
  return rows.flatMap((r) => {
    const o = r as { id?: unknown; title?: unknown };
    return typeof o.id === 'string' && typeof o.title === 'string' ? [{ id: o.id, title: o.title }] : [];
  });
}

export async function deleteDesign(id: string): Promise<void> {
  const { error } = await client().from('designs').delete().eq('id', id);
  if (error) {
    console.error('Design delete failed:', error.message);
    throw new Error('Could not delete this design.');
  }
}

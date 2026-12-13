import type { DesignSpec } from '../../../shared/schemas/designSpec';

/**
 * Stage 8: the rules of saving and managing designs, as plain functions (no React, no Supabase, no `@/` imports), so they
 * can be tested and the server test can import the same numbers the SQL uses.
 */

/** Same number as the restrictive policy `designs_insert_limit` in the migration (a test fails if they drift apart). */
export const DESIGN_MAX_PER_USER = 200;
export const TITLE_MAX_LENGTH = 120;
/** A revision a design has right after it is created (the column default). */
export const NEW_REVISION = 1;
/** Quiet time after the last edit before the editor saves by itself. */
export const AUTOSAVE_DELAY_MS = 2500;

/** The design was changed by someone else (another tab, another device) after this editor loaded it. */
export class DesignConflictError extends Error {
  constructor() {
    super('This design was changed in another tab or window after you opened it. Your changes here are NOT saved. Use "Save as copy" to keep them, or reload to see the latest version.');
    this.name = 'DesignConflictError';
  }
}

/** The design does not exist any more (deleted elsewhere) or is not the user's. */
export class DesignGoneError extends Error {
  constructor() {
    super('This design no longer exists (it may have been deleted). Use "Save as copy" to keep your changes as a new design.');
    this.name = 'DesignGoneError';
  }
}

/** Creating a design failed because the person already has the maximum number of designs (trigger `designs_enforce_limit`). */
export class DesignLimitError extends Error {
  constructor() {
    super(`You have reached the limit of ${DESIGN_MAX_PER_USER} designs. Delete a design in My designs, then save again. Your changes are still open here and are not lost.`);
    this.name = 'DesignLimitError';
  }
}

/** True for the error the insert trigger `designs_enforce_limit` raises (check_violation, message "design limit reached"). */
export function isDesignLimitError(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && error.code === '23514' && /design limit reached/i.test(error.message ?? '');
}

export type TitleCheck = { ok: true; title: string } | { ok: false; message: string };

export function validateTitle(raw: string): TitleCheck {
  const t = raw.trim();
  if (t.length === 0) return { ok: false, message: 'Give your design a name before saving.' };
  if (t.length > TITLE_MAX_LENGTH) return { ok: false, message: `Use at most ${TITLE_MAX_LENGTH} characters for the name.` };
  return { ok: true, title: t };
}

/** Name of a copy: "Copy of <name>", cut to fit the title limit. Copying a copy does not stack prefixes. */
export function copyTitle(title: string): string {
  const base = title.trim().replace(/^Copy of\s+/i, '') || 'Untitled design';
  const full = `Copy of ${base}`;
  return full.length <= TITLE_MAX_LENGTH ? full : `${full.slice(0, TITLE_MAX_LENGTH - 1).trimEnd()}…`;
}

export interface AutosaveInput {
  /** There is something to save (see isDirty in editorState). */
  dirty: boolean;
  signedIn: boolean;
  /** The editor has finished loading the design the URL points at. */
  ready: boolean;
  /** A save is running right now. */
  saving: boolean;
  /** The last attempt failed for exactly this content (nothing changed since). Prevents a retry loop. */
  failedForThisContent: boolean;
  /** A conflict was reported: autosave stays off until the person decides (copy or reload). */
  conflict: boolean;
  /** The name is empty or too long, so a save would be refused anyway. */
  titleValid: boolean;
}

export function shouldAutosave(i: AutosaveInput): boolean {
  return i.dirty && i.signedIn && i.ready && !i.saving && !i.failedForThisContent && !i.conflict && i.titleValid;
}

/** What one save needs to know about the editor. A snapshot, so later edits cannot change what is being written. */
export interface SaveSnapshot {
  designId: string | null;
  revision: number | null;
  title: string;
  spec: DesignSpec;
}

export interface SaveApi {
  create(ownerId: string, title: string, spec: DesignSpec): Promise<string>;
  /** Resolves with the revision after the update; throws DesignConflictError / DesignGoneError. */
  update(id: string, title: string, spec: DesignSpec, expectedRevision: number | null): Promise<number>;
}

export interface SaveResult {
  id: string;
  revision: number;
  title: string;
  /** True when a new row was created (a first save, or a copy). */
  created: boolean;
}

/**
 * Writes one snapshot. `mode: 'copy'` creates a new design from a saved one (the original row is never touched); `mode: 'save'`
 * creates only when the design has no row yet, otherwise updates it, so saving twice never makes a duplicate.
 */
export async function saveSnapshot(api: SaveApi, ownerId: string, snap: SaveSnapshot, mode: 'save' | 'copy'): Promise<SaveResult> {
  const check = validateTitle(snap.title);
  if (!check.ok) throw new Error(check.message);
  // "Save as copy" of a design that has no row yet is simply its first save (nothing to copy from).
  const asCopy = mode === 'copy' && snap.designId !== null;
  if (asCopy || snap.designId === null) {
    const title = asCopy ? copyTitle(check.title) : check.title;
    const id = await api.create(ownerId, title, snap.spec);
    return { id, revision: NEW_REVISION, title, created: true };
  }
  const revision = await api.update(snap.designId, check.title, snap.spec, snap.revision);
  return { id: snap.designId, revision, title: check.title, created: false };
}

/** One-line text for "which designs use this image". */
export function describeAssetUsage(designs: readonly { title: string }[]): string {
  if (designs.length === 0) return 'No saved design uses this image.';
  const names = designs.slice(0, 3).map((d) => `“${d.title}”`).join(', ');
  const more = designs.length > 3 ? ` and ${designs.length - 3} more` : '';
  const noun = designs.length === 1 ? 'design uses' : 'designs use';
  return `${designs.length} saved ${noun} this image: ${names}${more}. After deleting it they will show an empty frame there.`;
}

// ---------- lost response after a write (Stage 8.1) ----------

/** JSON with sorted keys, so two copies of the same content compare equal whatever the key order (the database re-orders keys). */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export function sameContent(a: { title: string; spec: unknown }, b: { title: string; spec: unknown }): boolean {
  return a.title.trim() === b.title.trim() && canonicalJson(a.spec) === canonicalJson(b.spec);
}

/** What the server holds for a design right now. */
export interface DesignServerState { revision: number; title: string; spec: unknown }

export interface ReadApi {
  /** null when the design does not exist (or is not the caller's). */
  read(id: string): Promise<DesignServerState | null>;
}

/** A write whose answer never arrived: it may or may not have been applied. */
export interface UnsureWrite { id: string; revision: number; title: string; spec: unknown }

export type Reconciled = 'not-applied' | 'applied' | 'conflict' | 'gone';

/**
 * Decides what happened to a write whose answer was lost, by comparing the server row with what we tried to write.
 * - same revision as before          -> the write never arrived: safe to try again with the same revision
 * - revision + 1 and the same content -> the write arrived: our own change, NOT a conflict
 * - anything else                    -> somebody else changed it: a real conflict
 */
export function reconcileAfterLostResponse(unsure: UnsureWrite, server: DesignServerState | null): Reconciled {
  if (server === null) return 'gone';
  if (server.revision === unsure.revision) return 'not-applied';
  if (server.revision === unsure.revision + 1 && sameContent(server, unsure)) return 'applied';
  return 'conflict';
}

/**
 * Should the editor move to /studio/<id> after a save? Only when a NEW row was created and the editor still shows that
 * design: from /studio (a new design, also for autosave), or after "Save as copy" the person asked for. Never when the
 * person has meanwhile moved to another design (the save must not pull them back).
 */
export function shouldNavigateAfterSave(i: {
  created: boolean; mode: 'save' | 'copy'; background: boolean; routeDesignId: string | undefined; resultId: string;
  stillShowingSavedDesign: boolean; mounted: boolean;
}): boolean {
  if (!i.mounted || !i.stillShowingSavedDesign || !i.created || i.routeDesignId === i.resultId) return false;
  return i.mode === 'copy' ? !i.background : i.routeDesignId === undefined;
}

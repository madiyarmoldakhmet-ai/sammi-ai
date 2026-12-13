import { z } from 'zod';
import { DesignSpecSchema, type DesignSpec } from '@/shared/schemas/designSpec';

import { TITLE_MAX_LENGTH, validateTitle } from './designManagement';

export const TITLE_MAX = TITLE_MAX_LENGTH;

export const DesignRowSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  template_id: z.string(),
  spec: z.unknown(),
  created_at: z.string(),
  updated_at: z.string(),
  /** Added in Stage 8. Rows read from a database without the migration have none: treated as 1. */
  revision: z.number().int().min(1).optional(),
});

export interface SavedDesign {
  id: string;
  title: string;
  templateId: string;
  spec: DesignSpec;
  updatedAt: string;
  createdAt: string;
  /** Raised by the server on every update; sent back on save to detect changes made elsewhere. */
  revision: number;
}

/** Turns a database row into a design, or null when its spec is not a valid DesignSpec. */
export function parseDesignRow(row: unknown): SavedDesign | null {
  const r = DesignRowSchema.safeParse(row);
  if (!r.success) return null;
  const spec = DesignSpecSchema.safeParse(r.data.spec);
  if (!spec.success) return null;
  return { id: r.data.id, title: r.data.title, templateId: spec.data.templateId, spec: spec.data, updatedAt: r.data.updated_at, createdAt: r.data.created_at, revision: r.data.revision ?? 1 };
}

export type SaveCheck = { ok: true; title: string; spec: DesignSpec } | { ok: false; message: string };

/** Validates a design before it is written to the database. */
export function validateForSave(title: string, spec: unknown): SaveCheck {
  const named = validateTitle(title);
  if (!named.ok) return { ok: false, message: named.message };
  const t = named.title;
  const parsed = DesignSpecSchema.safeParse(spec);
  if (!parsed.success) return { ok: false, message: 'This design has invalid data and cannot be saved. Undo your last change and try again.' };
  return { ok: true, title: t, spec: parsed.data };
}

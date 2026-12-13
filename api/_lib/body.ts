import type { VercelRequest } from '@vercel/node';
import type { z } from 'zod';
import { ApiError } from './errors.js';

/** Parses and validates a JSON body. Error messages name fields, never echo submitted values. */
export function readJson<S extends z.ZodTypeAny>(req: VercelRequest, schema: S, maxBytes = 100_000): z.infer<S> {
  const body: unknown = req.body;
  if (body === undefined || body === null || typeof body !== 'object') {
    throw new ApiError(400, 'invalid_body', 'Send a JSON body.');
  }
  if (JSON.stringify(body).length > maxBytes) throw new ApiError(413, 'body_too_large', 'The request is too large.');
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ApiError(400, 'invalid_body', `Invalid request${first ? ` (${first.path.join('.') || 'body'})` : ''}.`);
  }
  return parsed.data;
}

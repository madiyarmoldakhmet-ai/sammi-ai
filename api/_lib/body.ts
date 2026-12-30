import type { VercelRequest } from '@vercel/node';
import type { z } from 'zod';
import { ApiError } from './errors.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_JSON_DEPTH = 16;
const MAX_JSON_NODES = 8000;

/**
 * Guards against prototype-pollution keys, deeply nested JSON bombs, and
 * oversized collection memory exhaustion before running schema validation.
 */
export function assertSafeJsonStructure(value: unknown): void {
  let nodes = 0;
  const stack: Array<{ val: unknown; depth: number }> = [{ val: value, depth: 0 }];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    nodes += 1;
    if (nodes > MAX_JSON_NODES) {
      throw new ApiError(413, 'body_too_complex', 'The request structure is too large.');
    }
    if (cur.depth > MAX_JSON_DEPTH) {
      throw new ApiError(400, 'body_too_deep', 'The request nesting depth is too deep.');
    }
    if (Array.isArray(cur.val)) {
      for (let i = 0; i < cur.val.length; i += 1) {
        stack.push({ val: cur.val[i], depth: cur.depth + 1 });
      }
    } else if (cur.val && typeof cur.val === 'object') {
      const obj = cur.val as Record<string, unknown>;
      for (const key of Object.keys(obj)) {
        if (FORBIDDEN_KEYS.has(key)) {
          throw new ApiError(400, 'invalid_body', 'Invalid property name in request.');
        }
        stack.push({ val: obj[key], depth: cur.depth + 1 });
      }
    }
  }
}

/** Parses and validates a JSON body. Error messages name fields, never echo submitted values. */
export function readJson<S extends z.ZodTypeAny>(req: VercelRequest, schema: S, maxBytes = 100_000): z.infer<S> {
  const body: unknown = req.body;
  if (body === undefined || body === null || typeof body !== 'object') {
    throw new ApiError(400, 'invalid_body', 'Send a JSON body.');
  }
  if (JSON.stringify(body).length > maxBytes) throw new ApiError(413, 'body_too_large', 'The request is too large.');
  assertSafeJsonStructure(body);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ApiError(400, 'invalid_body', `Invalid request${first ? ` (${first.path.join('.') || 'body'})` : ''}.`);
  }
  return parsed.data;
}

import { z } from 'zod';
import { supabase } from './supabase';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

const ErrorBodySchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

/** Calls our own /api routes, attaches the user's session token and validates the response shape. */
export async function apiFetch<S extends z.ZodTypeAny>(
  path: string,
  schema: S,
  init: RequestInit = {},
): Promise<z.infer<S>> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session) headers.set('Authorization', `Bearer ${data.session.access_token}`);
  }

  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers });
  } catch {
    throw new ApiClientError(0, 'network_error', 'Could not reach the server. Check your connection.');
  }

  const body: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    const err = ErrorBodySchema.safeParse(body);
    throw new ApiClientError(
      res.status,
      err.success ? err.data.error.code : 'http_error',
      err.success ? err.data.error.message : `The request failed (HTTP ${res.status}).`,
    );
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiClientError(res.status, 'invalid_response', 'The server sent an unexpected response.');
  }
  return parsed.data;
}

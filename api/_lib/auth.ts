import type { VercelRequest } from '@vercel/node';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { UserScopedEnv, readEnv } from './env.js';
import { ApiError } from './errors.js';

export interface AuthedUser {
  id: string;
  email: string | undefined;
  /** Supabase client acting AS the user: row-level security applies. */
  client: SupabaseClient;
}

/** Verifies the bearer token with Supabase Auth and returns an RLS-scoped client. */
export async function requireUser(req: VercelRequest): Promise<AuthedUser> {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');

  const env = readEnv(UserScopedEnv);
  const client = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new ApiError(401, 'invalid_session', 'Your session has expired. Sign in again.');

  return { id: data.user.id, email: data.user.email, client };
}

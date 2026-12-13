import { createClient } from '@supabase/supabase-js';
import { env } from './env';

/** Null when env vars are missing, so the app can show a clear setup message instead of crashing. */
export const supabase =
  env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY
    ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY)
    : null;

export const isSupabaseConfigured = supabase !== null;

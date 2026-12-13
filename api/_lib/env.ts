import { z } from 'zod';
import { ApiError } from './errors.js';

/**
 * Each route declares ONLY the variables it needs and reads them through readEnv().
 * zod strips undeclared keys, so a route never even receives secrets it did not ask for.
 */
const url = z.string().url();
const nonEmpty = z.string().min(1);

/** Routes that act as the signed-in user (RLS applies). No privileged key. */
export const UserScopedEnv = z.object({
  SUPABASE_URL: url,
  SUPABASE_ANON_KEY: nonEmpty,
});

/** Routes that need privileged database access. Use only in server-side admin code. */
export const AdminEnv = z.object({
  SUPABASE_URL: url,
  SUPABASE_SERVICE_ROLE_KEY: nonEmpty,
});

/** AI provider settings (server only). Without them the AI Designer reports "not configured". */
export const AiEnv = z.object({
  ANTHROPIC_API_KEY: nonEmpty,
  AI_MODEL: nonEmpty,
});

/** Image generation (server only). Without OPENAI_API_KEY the AI Designer can still interpret text but reports "visualization not configured". */
export const ImageEnv = z.object({
  OPENAI_API_KEY: nonEmpty,
  // An empty `IMAGE_MODEL=` line (as copied from .env.example) means "use the default".
  IMAGE_MODEL: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(1).default('gpt-image-1')),
});

export type EnvSource = Record<string, string | undefined>;

/** Validates and returns just the variables declared by `schema`. Logs names, never values. */
export function readEnv<S extends z.ZodTypeAny>(schema: S, source: EnvSource = process.env): z.infer<S> {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    console.error('Server env invalid for this route:', Object.keys(parsed.error.flatten().fieldErrors));
    throw new ApiError(500, 'server_misconfigured', 'The server is not configured correctly.');
  }
  return parsed.data;
}

/** Non-throwing check, used by the health route. */
export function isEnvConfigured(schema: z.ZodTypeAny, source: EnvSource = process.env): boolean {
  return schema.safeParse(source).success;
}

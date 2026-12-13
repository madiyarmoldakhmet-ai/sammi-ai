import { z } from 'zod';

// Only PUBLIC values may live here. Secrets belong in server env (api/_lib/env.ts).
const ClientEnvSchema = z.object({
  VITE_SUPABASE_URL: z.string().url().optional(),
  VITE_SUPABASE_ANON_KEY: z.string().min(1).optional(),
});

const parsed = ClientEnvSchema.safeParse({
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL || undefined,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY || undefined,
});

if (!parsed.success) {
  console.error('Invalid client environment variables:', Object.keys(parsed.error.flatten().fieldErrors));
}

/** Falls back to "not configured" instead of crashing at startup; the UI then explains what is missing. */
export const env: z.infer<typeof ClientEnvSchema> = parsed.success ? parsed.data : {};

import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from './errors.js';

export const isOverLimit = (used: number, limit: number): boolean => used >= limit;

export type UsageKind = 'suggest' | 'interpret' | 'visualize';

/**
 * Per-user, per-kind usage limit stored in the database (works across serverless instances).
 * Runs as the user, so row-level security guarantees only their own rows are counted and written.
 * Stage 7: the count is filtered by `kind`, so interpreting text and generating images have separate budgets.
 */
export async function enforceUsageLimit(client: SupabaseClient, kind: UsageKind, limit: number, windowMs: number, now = Date.now()): Promise<void> {
  const since = new Date(now - windowMs).toISOString();
  const { count, error } = await client.from('ai_usage').select('id', { count: 'exact', head: true }).eq('kind', kind).gte('created_at', since);
  if (error) {
    console.error('Usage count failed:', error.message);
    throw new ApiError(500, 'usage_check_failed', 'Could not check your usage. Try again later.');
  }
  if (isOverLimit(count ?? 0, limit)) throw new ApiError(429, 'rate_limited', `You have reached the hourly limit for ${kind === 'suggest' ? 'AI suggestions' : kind === 'interpret' ? 'AI descriptions' : 'AI image generations'}. Try again later.`);
  const { error: insertError } = await client.from('ai_usage').insert({ kind });
  if (insertError) {
    console.error('Usage record failed:', insertError.message);
    throw new ApiError(500, 'usage_check_failed', 'Could not record your usage. Try again later.');
  }
}

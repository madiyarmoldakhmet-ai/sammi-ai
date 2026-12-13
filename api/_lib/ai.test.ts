import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { extractJson } from './aiPrompt';
import { anthropicProvider } from './aiProvider';
import { SuggestResponseSchema } from './aiSchemas';
import { ApiError } from './errors';
import { AiEnv, isEnvConfigured } from './env';
import { enforceUsageLimit, isOverLimit } from './usage';

const validResponse = {
  suggestions: [{ title: 'Add a pocket', rationale: 'Balances the chest.', changes: [{ op: 'add', view: 'front', kind: 'pocket', variant: 'patch' }, { op: 'setBase', color: '#111111' }] }],
};

describe('extractJson', () => {
  it('parses plain JSON, fenced JSON and JSON surrounded by prose', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! Here you go: {"a":{"b":2}} Hope that helps.')).toEqual({ a: { b: 2 } });
  });
  it('returns null for unusable text', () => {
    expect(extractJson('no json here')).toBe(null);
    expect(extractJson('{broken')).toBe(null);
  });
});

describe('response schema', () => {
  it('accepts a valid model answer and rejects invalid ones', () => {
    expect(SuggestResponseSchema.safeParse(validResponse).success).toBe(true);
    expect(SuggestResponseSchema.safeParse({ suggestions: [{ title: 'x', rationale: '', changes: [{ op: 'delete-everything' }] }] }).success).toBe(false);
    expect(SuggestResponseSchema.safeParse({ suggestions: [{ title: 'x', rationale: '', changes: [{ op: 'setBase', color: 'red' }] }] }).success).toBe(false);
    expect(SuggestResponseSchema.safeParse({ suggestions: Array(5).fill(validResponse.suggestions[0]) }).success).toBe(false);
  });
});

describe('anthropicProvider', () => {
  const cfg = { apiKey: 'sk-test-secret', model: 'some-model' };
  const okFetch = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: 'text', text: 'hello' }, { type: 'text', text: ' world' }] }), { status: 200 }));

  it('sends the key and model to the Messages API and joins text blocks', async () => {
    const out = await anthropicProvider(cfg, okFetch as unknown as typeof fetch).complete({ system: 's', user: 'u', maxTokens: 50 });
    expect(out).toBe('hello world');
    const [url, init] = okFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('sk-test-secret');
    expect(headers['anthropic-version']).toBe('2023-06-01');
    const sent = JSON.parse(String(init.body));
    expect(sent.model).toBe('some-model');
    expect(sent.max_tokens).toBe(50);
    expect(sent.system).toBe('s');
    expect(sent.messages).toEqual([{ role: 'user', content: 'u' }]);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
  it('maps provider failures to safe errors that never contain the key', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const cases: [number, number, string][] = [[429, 503, 'ai_busy'], [500, 502, 'ai_provider_error'], [401, 502, 'ai_provider_error']];
    for (const [status, expected, code] of cases) {
      const f = vi.fn(async () => new Response('{"error":"sk-test-secret leaked"}', { status }));
      let err: unknown;
      try { await anthropicProvider(cfg, f as unknown as typeof fetch).complete({ system: '', user: '', maxTokens: 1 }); } catch (e) { err = e; }
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(expected);
      expect((err as ApiError).code).toBe(code);
      expect((err as ApiError).message).not.toContain('sk-test');
    }
    expect(JSON.stringify(spy.mock.calls)).not.toContain('sk-test');
    spy.mockRestore();
  });
  it('maps network failures and empty answers', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const down = vi.fn(async () => { throw new Error('boom'); });
    let err: unknown;
    try { await anthropicProvider(cfg, down as unknown as typeof fetch).complete({ system: '', user: '', maxTokens: 1 }); } catch (e) { err = e; }
    expect((err as ApiError).status).toBe(504);
    const empty = vi.fn(async () => new Response(JSON.stringify({ content: [] }), { status: 200 }));
    try { await anthropicProvider(cfg, empty as unknown as typeof fetch).complete({ system: '', user: '', maxTokens: 1 }); } catch (e) { err = e; }
    expect((err as ApiError).code).toBe('ai_bad_output');
    spy.mockRestore();
  });
});

describe('AI configuration', () => {
  it('is configured only when both the key and the model are set', () => {
    expect(isEnvConfigured(AiEnv, {})).toBe(false);
    expect(isEnvConfigured(AiEnv, { ANTHROPIC_API_KEY: 'k' })).toBe(false);
    expect(isEnvConfigured(AiEnv, { ANTHROPIC_API_KEY: 'k', AI_MODEL: 'm' })).toBe(true);
  });
});

describe('usage limit', () => {
  const fake = (count: number | null, countError = false, insertError = false) => {
    const inserted: unknown[] = [];
    const counted: unknown[] = [];
    const client = {
      from: () => ({
        select: () => ({ eq: (column: string, value: unknown) => { counted.push([column, value]); return { gte: async () => ({ count, error: countError ? { message: 'x' } : null }) }; } }),
        insert: async (row: unknown) => { inserted.push(row); return { error: insertError ? { message: 'x' } : null }; },
      }),
    } as unknown as SupabaseClient;
    return { client, inserted, counted };
  };
  it('counts only the same kind of request (Stage 7: separate budgets per kind)', async () => {
    const { client, counted } = fake(0);
    await enforceUsageLimit(client, 'visualize', 10, 3_600_000);
    expect(counted).toEqual([['kind', 'visualize']]);
  });
  it('isOverLimit', () => {
    expect(isOverLimit(19, 20)).toBe(false);
    expect(isOverLimit(20, 20)).toBe(true);
  });
  it('records usage and allows calls under the limit', async () => {
    const { client, inserted } = fake(3);
    await enforceUsageLimit(client, 'suggest', 20, 3_600_000);
    expect(inserted).toEqual([{ kind: 'suggest' }]);
  });
  it('blocks with 429 at the limit and records nothing', async () => {
    const { client, inserted } = fake(20);
    let err: unknown;
    try { await enforceUsageLimit(client, 'suggest', 20, 3_600_000); } catch (e) { err = e; }
    expect((err as ApiError).status).toBe(429);
    expect(inserted.length).toBe(0);
  });
  it('fails closed when usage cannot be checked or recorded', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const f of [fake(0, true), fake(0, false, true)]) {
      let err: unknown;
      try { await enforceUsageLimit(f.client, 'suggest', 20, 3_600_000); } catch (e) { err = e; }
      expect((err as ApiError).status).toBe(500);
    }
    spy.mockRestore();
  });
});

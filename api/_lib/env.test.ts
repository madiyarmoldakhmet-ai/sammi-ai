import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './errors';
import { AdminEnv, UserScopedEnv, isEnvConfigured, readEnv } from './env';

const user = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'anon' };

describe('readEnv', () => {
  it('does not require the service-role key for user-scoped routes', () => {
    expect(readEnv(UserScopedEnv, user)).toEqual(user);
  });

  it('never returns variables the route did not declare', () => {
    const result = readEnv(UserScopedEnv, { ...user, SUPABASE_SERVICE_ROLE_KEY: 'secret' });
    expect(result).not.toHaveProperty('SUPABASE_SERVICE_ROLE_KEY');
  });

  it('admin routes require the service-role key', () => {
    expect(isEnvConfigured(AdminEnv, user)).toBe(false);
    expect(isEnvConfigured(AdminEnv, { SUPABASE_URL: user.SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: 'k' })).toBe(true);
  });

  it('throws a 500 ApiError without leaking values when a variable is missing or invalid', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let caught: unknown;
    try {
      readEnv(UserScopedEnv, { SUPABASE_URL: 'not-a-url', SUPABASE_ANON_KEY: 'topsecret' });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(500);
    expect((caught as ApiError).message).not.toContain('topsecret');
    expect(JSON.stringify(spy.mock.calls)).not.toContain('topsecret');
    spy.mockRestore();
  });
});

import { describe, expect, it } from 'vitest';
import { describeAuthError } from './authErrors';

describe('describeAuthError', () => {
  it('maps known codes to friendly text', () => {
    expect(describeAuthError({ code: 'invalid_credentials' })).toBe('Incorrect email or password.');
    expect(describeAuthError({ code: 'over_email_send_rate_limit' })).toContain('Too many attempts');
    expect(describeAuthError({ status: 429 })).toContain('Too many attempts');
  });
  it('does not reveal whether an email is already registered', () => {
    const msg = describeAuthError({ code: 'user_already_exists', message: 'User already registered' });
    expect(msg).not.toContain('already registered');
    expect(describeAuthError({ code: 'email_exists' })).toBe(msg);
  });
  it('detects network failures', () => {
    expect(describeAuthError({ name: 'AuthRetryableFetchError', status: 0 })).toContain('Could not reach the server');
  });
  it('never echoes raw provider messages for unknown errors', () => {
    const msg = describeAuthError({ code: 'weird', message: 'SECRET internal detail' });
    expect(msg).not.toContain('SECRET');
  });
});

import { describe, expect, it } from 'vitest';
import { PASSWORD_MAX, ProfileUpdateSchema, RequestResetSchema, ResetPasswordSchema, SignInSchema, SignUpSchema, fieldErrors } from './authSchemas';

const valid = { displayName: ' Alice ', email: ' Alice@Example.COM ', password: 'correct horse', confirmPassword: 'correct horse' };

describe('SignUpSchema', () => {
  it('accepts valid input and normalizes email and name', () => {
    const parsed = SignUpSchema.parse(valid);
    expect(parsed.email).toBe('alice@example.com');
    expect(parsed.displayName).toBe('Alice');
  });
  it('rejects short passwords', () => {
    expect(SignUpSchema.safeParse({ ...valid, password: 'short', confirmPassword: 'short' }).success).toBe(false);
  });
  it('rejects passwords above the bcrypt limit', () => {
    const long = 'a'.repeat(PASSWORD_MAX + 1);
    expect(SignUpSchema.safeParse({ ...valid, password: long, confirmPassword: long }).success).toBe(false);
  });
  it('rejects mismatched confirmation and reports it on confirmPassword', () => {
    const r = SignUpSchema.safeParse({ ...valid, confirmPassword: 'different one' });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).confirmPassword).toBe('Passwords do not match.');
  });
  it('rejects invalid email, blank name and over-long name', () => {
    expect(SignUpSchema.safeParse({ ...valid, email: 'nope' }).success).toBe(false);
    expect(SignUpSchema.safeParse({ ...valid, displayName: '   ' }).success).toBe(false);
    expect(SignUpSchema.safeParse({ ...valid, displayName: 'x'.repeat(81) }).success).toBe(false);
  });
});

describe('other auth schemas', () => {
  it('SignIn only requires a non-empty password (no length rules on existing accounts)', () => {
    expect(SignInSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
    expect(SignInSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
  it('RequestReset needs a valid email', () => {
    expect(RequestResetSchema.safeParse({ email: 'a@b.co' }).success).toBe(true);
    expect(RequestResetSchema.safeParse({ email: 'a' }).success).toBe(false);
  });
  it('ResetPassword enforces length and match', () => {
    expect(ResetPasswordSchema.safeParse({ password: 'long enough', confirmPassword: 'long enough' }).success).toBe(true);
    expect(ResetPasswordSchema.safeParse({ password: 'long enough', confirmPassword: 'other' }).success).toBe(false);
    expect(ResetPasswordSchema.safeParse({ password: 'short', confirmPassword: 'short' }).success).toBe(false);
  });
  it('ProfileUpdate trims and bounds the name', () => {
    expect(ProfileUpdateSchema.parse({ displayName: '  Sam ' }).displayName).toBe('Sam');
    expect(ProfileUpdateSchema.safeParse({ displayName: '' }).success).toBe(false);
  });
});

import { z } from 'zod';

export const PASSWORD_MIN = 8; // matches supabase/config.toml minimum_password_length
export const PASSWORD_MAX = 72; // bcrypt limit used by Supabase Auth

const email = z.string().trim().toLowerCase().email('Enter a valid email address.');
const password = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`);
const displayName = z.string().trim().min(1, 'Enter your name.').max(80, 'Use at most 80 characters.');

const passwordsMatch = (d: { password: string; confirmPassword: string }) => d.password === d.confirmPassword;
const mismatch = { path: ['confirmPassword'], message: 'Passwords do not match.' };

export const SignInSchema = z.object({ email, password: z.string().min(1, 'Enter your password.') });
export const SignUpSchema = z
  .object({ displayName, email, password, confirmPassword: z.string() })
  .refine(passwordsMatch, mismatch);
export const RequestResetSchema = z.object({ email });
export const ResetPasswordSchema = z.object({ password, confirmPassword: z.string() }).refine(passwordsMatch, mismatch);
export const ProfileUpdateSchema = z.object({ displayName });

export type FieldErrors = Record<string, string>;

/** First message per field, for inline form errors. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

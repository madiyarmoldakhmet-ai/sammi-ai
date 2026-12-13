import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Field, Notice, PageShell, PrimaryButton } from '@/shared/ui/ui';
import { useAuth } from './AuthProvider';
import { ResetPasswordSchema, fieldErrors, PASSWORD_MIN, type FieldErrors } from './authSchemas';

/** Opened from the emailed recovery link; Supabase turns the link into a session, then the user sets a new password. */
export function ResetPasswordPage() {
  const { status, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: '', confirmPassword: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  if (status === 'loading') {
    return (
      <PageShell title="Reset password">
        <p role="status" className="text-gray-600">
          Checking your reset link…
        </p>
      </PageShell>
    );
  }

  if (status !== 'authenticated') {
    return (
      <PageShell title="Link expired" intro="This reset link is invalid or has expired.">
        <Link className="underline underline-offset-4" to="/forgot-password">
          Request a new link
        </Link>
      </PageShell>
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = ResetPasswordSchema.safeParse(form);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setPending(true);
    const { error } = await updatePassword(parsed.data.password);
    setPending(false);
    if (error) return setFormError(error);
    navigate('/account', { replace: true });
  }

  return (
    <PageShell title="Choose a new password">
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        {formError ? <Notice kind="error">{formError}</Notice> : null}
        <Field id="password" label={`New password (min. ${PASSWORD_MIN} characters)`} type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
        <Field id="confirm" label="Confirm new password" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} />
        <PrimaryButton type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save password'}
        </PrimaryButton>
      </form>
    </PageShell>
  );
}

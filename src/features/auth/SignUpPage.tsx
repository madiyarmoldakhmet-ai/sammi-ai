import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Field, Notice, PageShell, PrimaryButton } from '@/shared/ui/ui';
import { useAuth } from './AuthProvider';
import { SignUpSchema, fieldErrors, PASSWORD_MIN, type FieldErrors } from './authSchemas';

export function SignUpPage() {
  const { signUp } = useAuth();
  const [form, setForm] = useState({ displayName: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = SignUpSchema.safeParse(form);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setPending(true);
    const { error, needsConfirmation } = await signUp({
      displayName: parsed.data.displayName,
      email: parsed.data.email,
      password: parsed.data.password,
    });
    setPending(false);
    if (error) return setFormError(error);
    if (needsConfirmation) setSentTo(parsed.data.email);
    // Otherwise a session exists and the guest-only guard redirects to the account page.
  }

  if (sentTo) {
    return (
      <PageShell title="Check your email">
        <Notice kind="success">
          If {sentTo} can be registered, a confirmation link is on its way. Open it to finish creating your account.
        </Notice>
        <Link className="text-sm underline underline-offset-4" to="/login">
          Back to sign in
        </Link>
      </PageShell>
    );
  }

  return (
    <PageShell title="Create account" intro="Customer accounts are free.">
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        {formError ? <Notice kind="error">{formError}</Notice> : null}
        <Field id="name" label="Name" autoComplete="name" value={form.displayName} onChange={set('displayName')} error={errors.displayName} />
        <Field id="email" label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
        <Field id="password" label={`Password (min. ${PASSWORD_MIN} characters)`} type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
        <Field id="confirm" label="Confirm password" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} />
        <PrimaryButton type="submit" disabled={pending}>
          {pending ? 'Creating account…' : 'Create account'}
        </PrimaryButton>
      </form>
      <p className="text-sm">
        Already registered?{' '}
        <Link className="underline underline-offset-4" to="/login">
          Sign in
        </Link>
      </p>
    </PageShell>
  );
}

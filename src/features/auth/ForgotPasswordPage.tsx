import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Field, Notice, PageShell, PrimaryButton } from '@/shared/ui/ui';
import { useAuth } from './AuthProvider';
import { RequestResetSchema, fieldErrors, type FieldErrors } from './authSchemas';

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = RequestResetSchema.safeParse({ email });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setPending(true);
    const { error } = await requestPasswordReset(parsed.data.email);
    setPending(false);
    if (error) return setFormError(error);
    setSentTo(parsed.data.email);
  }

  return (
    <PageShell title="Reset password" intro="Enter your email and we will send you a link to choose a new password.">
      {sentTo ? (
        <Notice kind="success">If an account exists for {sentTo}, a reset link is on its way.</Notice>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-6">
          {formError ? <Notice kind="error">{formError}</Notice> : null}
          <Field id="email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
          <PrimaryButton type="submit" disabled={pending}>
            {pending ? 'Sending…' : 'Send reset link'}
          </PrimaryButton>
        </form>
      )}
      <Link className="text-sm underline underline-offset-4" to="/login">
        Back to sign in
      </Link>
    </PageShell>
  );
}

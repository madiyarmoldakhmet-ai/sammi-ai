import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Field, Notice, PageShell, PrimaryButton } from '@/shared/ui/ui';
import { useAuth } from './AuthProvider';
import { SignInSchema, fieldErrors, type FieldErrors } from './authSchemas';

export function LoginPage() {
  const { signIn } = useAuth();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = SignInSchema.safeParse({ email, password });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setPending(true);
    const { error } = await signIn(parsed.data.email, parsed.data.password);
    // On success the guest-only guard redirects to the validated `next` target.
    if (error) {
      setFormError(error);
      setPending(false);
    }
  }

  const next = params.get('next');
  const withNext = (path: string) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);

  return (
    <PageShell title="Sign in" intro="Welcome back.">
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        {formError ? <Notice kind="error">{formError}</Notice> : null}
        <Field id="email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Field id="password" label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
        <PrimaryButton type="submit" disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </PrimaryButton>
      </form>
      <div className="flex justify-between text-sm">
        <Link className="underline underline-offset-4" to="/forgot-password">
          Forgot password?
        </Link>
        <Link className="underline underline-offset-4" to={withNext('/signup')}>
          Create an account
        </Link>
      </div>
    </PageShell>
  );
}

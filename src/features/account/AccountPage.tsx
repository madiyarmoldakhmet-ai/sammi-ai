import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { ProfileUpdateSchema, fieldErrors, type FieldErrors } from '@/features/auth/authSchemas';
import { Field, Notice, PageShell, PrimaryButton } from '@/shared/ui/ui';
import { updateDisplayName } from './profileApi';
import { useProfile } from './useProfile';
import { roleLabel } from './profileSchema';

export function AccountPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const userId = user?.id ?? '';

  const profile = useProfile();

  const [name, setName] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  useEffect(() => {
    if (profile.data) setName(profile.data.display_name ?? '');
  }, [profile.data]);

  const save = useMutation({
    mutationFn: (displayName: string) => updateDisplayName(userId, displayName),
    onSuccess: async () => {
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: ['profile', userId] });
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    const parsed = ProfileUpdateSchema.safeParse({ displayName: name });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    save.mutate(parsed.data.displayName);
  }

  async function onSignOut() {
    setSignOutError(null);
    const { error } = await signOut();
    if (error) return setSignOutError(error);
    navigate('/', { replace: true });
  }

  return (
    <PageShell title="Your account">
      {profile.isPending ? (
        <p role="status" className="text-gray-600">
          Loading your profile…
        </p>
      ) : profile.isError ? (
        <div className="space-y-4">
          <Notice kind="error">{profile.error.message}</Notice>
          <button type="button" className="text-sm underline underline-offset-4" onClick={() => void profile.refetch()}>
            Try again
          </button>
        </div>
      ) : (
        <>
          <dl className="divide-y divide-gray-200 border-y border-gray-200 text-sm">
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-gray-600">Email</dt>
              <dd className="[overflow-wrap:anywhere]">{user?.email}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-gray-600">Account type</dt>
              <dd>{roleLabel(profile.data.role)}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-gray-600">Member since</dt>
              <dd>{new Date(profile.data.created_at).toLocaleDateString()}</dd>
            </div>
          </dl>

          <form onSubmit={onSubmit} noValidate className="space-y-6">
            {save.isError ? <Notice kind="error">{save.error.message}</Notice> : null}
            {saved ? <Notice kind="success">Saved.</Notice> : null}
            <Field id="name" label="Name" autoComplete="name" value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} error={errors.displayName} />
            <PrimaryButton type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save changes'}
            </PrimaryButton>
          </form>
        </>
      )}

      <nav aria-label="Business" className="flex flex-col gap-2 border-t border-gray-200 pt-6 text-sm">
        <Link className="underline underline-offset-4" to="/business">
          Business account and applications
        </Link>
        {profile.data?.role === 'admin' ? (
          <Link className="underline underline-offset-4" to="/admin/applications">
            Review business applications
          </Link>
        ) : null}
      </nav>

      <div className="border-t border-gray-200 pt-6">
        {signOutError ? <Notice kind="error">{signOutError}</Notice> : null}
        <button type="button" onClick={() => void onSignOut()} className="mt-2 text-sm underline underline-offset-4">
          Sign out
        </button>
      </div>
    </PageShell>
  );
}

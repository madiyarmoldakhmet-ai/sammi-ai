import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useProfile } from '@/features/account/useProfile';
import { NotFound } from '@/shared/ui/NotFound';
import { PageShell } from '@/shared/ui/ui';
import { useAuth } from './AuthProvider';
import { decideAccess, decideAdminAccess, type Access, type ProfileState } from './routeGuard';

/** Renders the outcome of a pure access decision. Anything that is not an explicit "allow" never renders the page. */
function AccessGate({ access }: { access: Access }) {
  switch (access.type) {
    case 'allow':
      return <Outlet />;
    case 'redirect':
      return <Navigate to={access.to} replace />;
    case 'forbidden':
      return <NotFound />; // do not reveal that the admin area exists
    case 'wait':
      return (
        <PageShell title="Loading">
          <p role="status" className="text-gray-600">
            Checking your session…
          </p>
        </PageShell>
      );
    case 'unavailable':
      return (
        <PageShell title="Page unavailable" intro="This page could not be checked right now. Reload, or make sure Supabase is configured (see .env.example)." >
          {null}
        </PageShell>
      );
  }
}

export function RequireAuth() {
  const { status } = useAuth();
  const { pathname, search } = useLocation();
  return <AccessGate access={decideAccess({ guard: 'protected', status, pathname, search })} />;
}

export function GuestOnly() {
  const { status } = useAuth();
  const { pathname, search } = useLocation();
  return <AccessGate access={decideAccess({ guard: 'guest-only', status, pathname, search })} />;
}

/** UI convenience only: the database enforces admin-only access (RLS and the admin-checked review function). */
export function RequireAdmin() {
  const { status } = useAuth();
  const { pathname, search } = useLocation();
  const profile = useProfile();
  const state: ProfileState = profile.isPending
    ? { state: 'loading' }
    : profile.isError
      ? { state: 'error' }
      : { state: 'ready', role: profile.data.role };
  return <AccessGate access={decideAdminAccess({ status, pathname, search, profile: state })} />;
}

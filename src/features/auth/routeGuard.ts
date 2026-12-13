import { safeNextPath } from './redirects';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'unconfigured';
export type Access =
  | { type: 'allow' }
  | { type: 'wait' }
  | { type: 'unavailable' }
  | { type: 'forbidden' }
  | { type: 'redirect'; to: string };

export interface GuardInput {
  guard: 'protected' | 'guest-only';
  status: AuthStatus;
  pathname: string;
  search: string;
}

/** Pure routing decision, kept separate from React so it can be unit-tested. */
export function decideAccess({ guard, status, pathname, search }: GuardInput): Access {
  if (status === 'loading') return { type: 'wait' };
  if (status === 'unconfigured') return guard === 'protected' ? { type: 'unavailable' } : { type: 'allow' };

  if (guard === 'protected') {
    return status === 'authenticated'
      ? { type: 'allow' }
      : { type: 'redirect', to: `/login?next=${encodeURIComponent(pathname + search)}` };
  }

  return status === 'authenticated'
    ? { type: 'redirect', to: safeNextPath(new URLSearchParams(search).get('next')) }
    : { type: 'allow' };
}

export type ProfileState = { state: 'loading' } | { state: 'error' } | { state: 'ready'; role: 'customer' | 'admin' };

/**
 * UI-level convenience only. The real enforcement is in the database (RLS + the admin-checked
 * review function); a non-admin who bypasses this screen still cannot read or change anything.
 */
export function decideAdminAccess(input: Omit<GuardInput, 'guard'> & { profile: ProfileState }): Access {
  const base = decideAccess({ guard: 'protected', status: input.status, pathname: input.pathname, search: input.search });
  if (base.type !== 'allow') return base;
  if (input.profile.state === 'loading') return { type: 'wait' };
  if (input.profile.state === 'error') return { type: 'unavailable' };
  return input.profile.role === 'admin' ? { type: 'allow' } : { type: 'forbidden' };
}

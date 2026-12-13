import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/shared/lib/supabase';
import { describeAuthError } from './authErrors';
import type { AuthStatus } from './routeGuard';

const NOT_CONFIGURED = 'Authentication is not configured. Set the Supabase environment variables.';
const UNEXPECTED = 'Something went wrong. Please try again.';

type Result = { error: string | null };

interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  signUp(input: { displayName: string; email: string; password: string }): Promise<Result & { needsConfirmation: boolean }>;
  signIn(email: string, password: string): Promise<Result>;
  signOut(): Promise<Result>;
  requestPasswordReset(email: string): Promise<Result>;
  updatePassword(password: string): Promise<Result>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function run(action: () => Promise<{ error: { message?: string; code?: string; status?: number; name?: string } | null }>): Promise<Result> {
  if (!supabase) return { error: NOT_CONFIGURED };
  try {
    const { error } = await action();
    return { error: error ? describeAuthError(error) : null };
  } catch (err) {
    console.error('Auth call failed:', err);
    return { error: UNEXPECTED };
  }
}

const actions = {
  async signUp({ displayName, email, password }: { displayName: string; email: string; password: string }) {
    if (!supabase) return { error: NOT_CONFIGURED, needsConfirmation: false };
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName }, emailRedirectTo: `${window.location.origin}/account` },
      });
      if (error) return { error: describeAuthError(error), needsConfirmation: false };
      // No session means email confirmation is required. The same answer is shown for existing emails.
      return { error: null, needsConfirmation: data.session === null };
    } catch (err) {
      console.error('Sign-up failed:', err);
      return { error: UNEXPECTED, needsConfirmation: false };
    }
  },
  signIn: (email: string, password: string) =>
    run(() => supabase!.auth.signInWithPassword({ email, password })),
  signOut: () => run(() => supabase!.auth.signOut()),
  requestPasswordReset: (email: string) =>
    run(() => supabase!.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })),
  updatePassword: (password: string) => run(() => supabase!.auth.updateUser({ password })),
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>(supabase ? 'loading' : 'unconfigured');

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setStatus(data.session ? 'authenticated' : 'anonymous');
      })
      .catch((err: unknown) => {
        console.error('Could not read the session:', err);
        if (active) setStatus('anonymous');
      });

    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      setStatus(next ? 'authenticated' : 'anonymous');
      // Never keep one user's cached data around for the next person on this device.
      if (event === 'SIGNED_OUT') queryClient.clear();
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({ status, session, user: session?.user ?? null, ...actions }),
    [status, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

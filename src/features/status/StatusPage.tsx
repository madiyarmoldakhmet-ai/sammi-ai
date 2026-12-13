import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { apiFetch } from '@/shared/lib/apiClient';
import { isSupabaseConfigured } from '@/shared/lib/supabase';

const HealthSchema = z.object({
  status: z.literal('ok'),
  time: z.string(),
  services: z.object({ supabase: z.boolean() }),
});

type State = 'ok' | 'pending' | 'fail';

function Row({ label, state, detail }: { label: string; state: State; detail: string }) {
  const dot =
    state === 'ok'
      ? 'bg-brand-500'
      : state === 'fail'
        ? 'bg-danger'
        : 'border border-gray-400 bg-transparent';
  return (
    <li className="flex items-start gap-4 border-t border-gray-200 py-5">
      <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />
      <div className="min-w-0">
        <p className="font-medium">{label}</p>
        <p className="mt-1 text-sm text-gray-600 [overflow-wrap:anywhere]">{detail}</p>
      </div>
    </li>
  );
}

export function StatusPage() {
  const health = useQuery({ queryKey: ['health'], queryFn: () => apiFetch('/health', HealthSchema) });

  const apiState: State = health.isPending ? 'pending' : health.isError ? 'fail' : 'ok';
  const apiDetail = health.isPending
    ? 'Checking…'
    : health.isError
      ? `${health.error.message} When running with "npm run dev" the API is not available; use "vercel dev" instead.`
      : `Responding (server time ${health.data.time}).`;

  const serverDb = health.data?.services.supabase;

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-6 py-16 sm:py-24">
      <h1 className="font-display text-[clamp(3.5rem,16vw,7.5rem)] font-bold leading-[0.9] tracking-tight">
        SAMMI AI
      </h1>
      <p className="mt-6 max-w-md text-lg text-gray-600">
        Design, customize and order clothing. This build is the technical foundation; the Studio arrives in a later phase.
      </p>

      <section aria-labelledby="status-heading" className="mt-16">
        <div className="flex items-baseline justify-between pb-4">
          <h2 id="status-heading" className="text-sm font-semibold">
            System status
          </h2>
          <button
            type="button"
            onClick={() => void health.refetch()}
            disabled={health.isFetching}
            className="text-sm underline underline-offset-4 disabled:opacity-50"
          >
            {health.isFetching ? 'Checking…' : 'Check again'}
          </button>
        </div>
        <ul>
          <Row label="Web app" state="ok" detail="Loaded." />
          <Row label="API" state={apiState} detail={apiDetail} />
          <Row
            label="Database (browser)"
            state={isSupabaseConfigured ? 'ok' : 'fail'}
            detail={
              isSupabaseConfigured
                ? 'Supabase URL and anon key are set.'
                : 'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see .env.example).'
            }
          />
          <Row
            label="Database (server)"
            state={serverDb === undefined ? (health.isError ? 'fail' : 'pending') : serverDb ? 'ok' : 'fail'}
            detail={
              serverDb === undefined
                ? health.isError
                  ? 'Unknown: the API did not respond.'
                  : 'Waiting for the API.'
                : serverDb
                  ? 'Server-side Supabase variables are set.'
                  : 'Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY in Vercel.'
            }
          />
        </ul>
      </section>
    </main>
  );
}

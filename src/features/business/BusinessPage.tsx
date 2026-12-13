import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { Notice, PageShell, StatusBadge } from '@/shared/ui/ui';
import { listMyApplications, listMyOrganizations } from './applicationApi';
import { ORG_TYPE_LABELS, STATUS_LABELS } from './applicationSchemas';

export function BusinessPage() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const enabled = userId !== '';
  const apps = useQuery({ queryKey: ['my-applications', userId], queryFn: () => listMyApplications(userId), enabled });
  const orgs = useQuery({ queryKey: ['my-organizations', userId], queryFn: () => listMyOrganizations(userId), enabled });

  const hasPending = apps.data?.some((a) => a.status === 'pending') ?? false;

  return (
    <PageShell title="Business account" intro="Stores, ateliers and manufacturers apply here. Business access is granted only after an administrator approves your application." wide>
      <section aria-labelledby="orgs-h" className="space-y-4">
        <h2 id="orgs-h" className="text-sm font-semibold">
          Your organizations
        </h2>
        {orgs.isPending ? (
          <p role="status" className="text-gray-600">Loading…</p>
        ) : orgs.isError ? (
          <Notice kind="error">{orgs.error.message}</Notice>
        ) : orgs.data.length === 0 ? (
          <p className="text-sm text-gray-600">You do not belong to any organization yet.</p>
        ) : (
          <ul className="divide-y divide-gray-200 border-y border-gray-200">
            {orgs.data.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="font-medium">{o.name}</p>
                  <p className="text-sm text-gray-600">
                    {ORG_TYPE_LABELS[o.orgType]} · {o.role}
                  </p>
                </div>
                <StatusBadge tone={o.status === 'active' ? 'approved' : 'rejected'}>{o.status === 'active' ? 'Active' : 'Suspended'}</StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="apps-h" className="space-y-4">
        <h2 id="apps-h" className="text-sm font-semibold">
          Your applications
        </h2>
        {apps.isPending ? (
          <p role="status" className="text-gray-600">Loading…</p>
        ) : apps.isError ? (
          <div className="space-y-3">
            <Notice kind="error">{apps.error.message}</Notice>
            <button type="button" className="text-sm underline underline-offset-4" onClick={() => void apps.refetch()}>
              Try again
            </button>
          </div>
        ) : apps.data.length === 0 ? (
          <p className="text-sm text-gray-600">You have not applied yet.</p>
        ) : (
          <ul className="space-y-4">
            {apps.data.map((a) => (
              <li key={a.id} className="space-y-2 border border-gray-200 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-medium">{a.business_name}</p>
                    <p className="text-sm text-gray-600">
                      {ORG_TYPE_LABELS[a.org_type]} · submitted {new Date(a.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <StatusBadge tone={a.status}>{STATUS_LABELS[a.status]}</StatusBadge>
                </div>
                {a.status === 'pending' ? <p className="text-sm text-gray-600">An administrator will review this. The decision will appear here.</p> : null}
                {a.status === 'rejected' && a.review_note ? (
                  <p className="text-sm">
                    <span className="font-medium">Reason: </span>
                    {a.review_note}
                  </p>
                ) : null}
                {a.status === 'approved' ? <p className="text-sm text-gray-600">Approved. Your organization is listed above.</p> : null}
              </li>
            ))}
          </ul>
        )}

        {apps.data !== undefined && !hasPending ? (
          <Link to="/business/apply" className="inline-block bg-ink px-6 py-3 text-paper transition-colors hover:bg-brand-600">
            {apps.data.length === 0 ? 'Apply for a business account' : 'Submit a new application'}
          </Link>
        ) : null}
      </section>
    </PageShell>
  );
}

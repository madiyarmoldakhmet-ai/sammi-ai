import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listApplicationsForAdmin, reviewApplication, type AdminApplication } from '@/features/business/applicationApi';
import {
  ORG_TYPE_LABELS, ReviewDecisionSchema, STATUS_LABELS, safeHref, type ApplicationStatus,
} from '@/features/business/applicationSchemas';
import { Notice, PageShell, StatusBadge, TextareaField } from '@/shared/ui/ui';

type Filter = ApplicationStatus | 'all';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
];

export function AdminApplicationsPage() {
  const [filter, setFilter] = useState<Filter>('pending');
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['admin-applications', filter], queryFn: () => listApplicationsForAdmin(filter) });

  return (
    <PageShell title="Business applications" intro="Approving creates the organization and makes the applicant its owner." wide>
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => {
              setFilter(f.value);
              setOpenId(null);
            }}
            className={`border px-4 py-2 text-sm ${filter === f.value ? 'border-ink bg-ink text-paper' : 'border-gray-200'}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {list.isPending ? (
        <p role="status" className="text-gray-600">Loading applications…</p>
      ) : list.isError ? (
        <div className="space-y-3">
          <Notice kind="error">{list.error.message}</Notice>
          <button type="button" className="text-sm underline underline-offset-4" onClick={() => void list.refetch()}>
            Try again
          </button>
        </div>
      ) : list.data.length === 0 ? (
        <p className="text-sm text-gray-600">No applications in this view.</p>
      ) : (
        <ul className="space-y-4">
          {list.data.map((a) => (
            <ApplicationCard key={a.id} app={a} open={openId === a.id} onToggle={() => setOpenId(openId === a.id ? null : a.id)} />
          ))}
        </ul>
      )}
    </PageShell>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-gray-600">{label}</dt>
      <dd className="[overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function ApplicationCard({ app, open, onToggle }: { app: AdminApplication; open: boolean; onToggle: () => void }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | undefined>(undefined);

  const review = useMutation({
    mutationFn: (v: { decision: 'approve' | 'reject'; note: string }) => reviewApplication(app.id, v.decision, v.note),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin-applications'] });
    },
  });

  function decide(decision: 'approve' | 'reject') {
    const parsed = ReviewDecisionSchema.safeParse({ decision, note });
    if (!parsed.success) return setNoteError(parsed.error.issues[0]?.message);
    setNoteError(undefined);
    review.mutate(parsed.data);
  }

  const panelId = `panel-${app.id}`;
  return (
    <li className="border border-gray-200">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={onToggle} className="flex w-full items-start justify-between gap-4 p-4 text-left">
        <span>
          <span className="block font-medium">{app.business_name}</span>
          <span className="block text-sm text-gray-600">
            {ORG_TYPE_LABELS[app.org_type]} · {app.applicantName ?? 'Unnamed applicant'} · {new Date(app.created_at).toLocaleDateString()}
          </span>
        </span>
        <StatusBadge tone={app.status}>{STATUS_LABELS[app.status]}</StatusBadge>
      </button>

      {open ? (
        <div id={panelId} className="space-y-6 border-t border-gray-200 p-4">
          <dl className="divide-y divide-gray-200 text-sm">
            <Detail label="About">{app.description}</Detail>
            {app.specialization ? <Detail label="Specialization">{app.specialization}</Detail> : null}
            <Detail label="Location">{[app.city, app.country].filter(Boolean).join(', ') || '—'}</Detail>
            <Detail label="Contact">{[app.contact_email, app.contact_phone].filter(Boolean).join(' · ') || '—'}</Detail>
            <Detail label="Website">
              {safeHref(app.website) ? (
                <a className="underline underline-offset-4" href={app.website ?? ''} target="_blank" rel="noopener noreferrer">
                  {app.website}
                </a>
              ) : (
                '—'
              )}
            </Detail>
            <Detail label="Portfolio">
              {app.portfolio_links.length === 0 ? (
                '—'
              ) : (
                <ul className="space-y-1">
                  {app.portfolio_links.map((link) => (
                    <li key={link}>
                      {safeHref(link) ? (
                        <a className="underline underline-offset-4" href={link} target="_blank" rel="noopener noreferrer">
                          {link}
                        </a>
                      ) : (
                        link
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Detail>
            <Detail label="Tax ID">{app.tax_id ?? '—'}</Detail>
            {app.status !== 'pending' ? (
              <Detail label="Decision">
                {STATUS_LABELS[app.status]}
                {app.reviewed_at ? ` on ${new Date(app.reviewed_at).toLocaleDateString()}` : ''}
                {app.review_note ? ` — ${app.review_note}` : ''}
              </Detail>
            ) : null}
          </dl>

          {app.status === 'pending' ? (
            <div className="space-y-4">
              {review.isError ? <Notice kind="error">{review.error.message}</Notice> : null}
              <TextareaField
                id={`note-${app.id}`}
                label="Note to the applicant"
                hint="Required when rejecting. Shown to the applicant."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                error={noteError}
              />
              <div className="flex flex-wrap gap-3">
                <button type="button" disabled={review.isPending} onClick={() => decide('approve')} className="bg-ink px-6 py-3 text-paper transition-colors hover:bg-brand-600 disabled:opacity-50">
                  {review.isPending ? 'Saving…' : 'Approve'}
                </button>
                <button type="button" disabled={review.isPending} onClick={() => decide('reject')} className="border border-ink px-6 py-3 transition-colors hover:bg-gray-50 disabled:opacity-50">
                  Reject
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

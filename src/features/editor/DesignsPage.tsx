import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createEmptyDesignSpec } from '@/shared/schemas/designSpec';
import { Notice, PageShell } from '@/shared/ui/ui';
import { SmallButton } from './components/controls';
import { ScenePreview } from './components/ScenePreview';
import { TEMPLATES, getTemplate } from './model/templates';
import { useAuth } from '@/features/auth/AuthProvider';
import { deleteDesign, duplicateDesign, listDesigns, renameDesign } from './persistence/designApi';
import { DESIGN_MAX_PER_USER, TITLE_MAX_LENGTH } from './persistence/designManagement';

export function DesignsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [renameId, setRenameId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const list = useQuery({ queryKey: ['designs'], queryFn: listDesigns });
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: (id: string) => deleteDesign(id),
    onSuccess: async () => {
      setConfirmId(null);
      await queryClient.invalidateQueries({ queryKey: ['designs'] });
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['designs'] });
  const rename = useMutation({
    mutationFn: (v: { id: string; title: string }) => renameDesign(v.id, v.title),
    onSuccess: async () => { setRenameId(null); await refresh(); },
  });
  const copy = useMutation({
    mutationFn: (id: string) => duplicateDesign(user?.id ?? '', id),
    onSuccess: async () => { await refresh(); },
  });
  const blanks = useMemo(() => TEMPLATES.map((t) => ({ t, spec: createEmptyDesignSpec(t.id, '#E8E6E1') })), []);

  return (
    <PageShell title="Studio" intro="Start a new design from a garment, or continue where you left off." wide>
      <section aria-labelledby="new-h" className="space-y-3">
        <h2 id="new-h" className="text-sm font-semibold">Start a new design</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {blanks.map(({ t, spec }) => (
            <li key={t.id}>
              <Link to={`/studio?template=${t.id}`} className="block border border-gray-200 p-2 transition-colors hover:border-ink">
                <ScenePreview spec={spec} alt="" className="aspect-[4/5] w-full object-contain" />
                <span className="mt-2 block text-sm font-medium">{t.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="mine-h" className="space-y-3">
        <h2 id="mine-h" className="text-sm font-semibold">My designs</h2>
        {list.isPending ? (
          <p role="status" className="text-gray-600">Loading your designs…</p>
        ) : list.isError ? (
          <div className="space-y-3">
            <Notice kind="error">{list.error.message}</Notice>
            <button type="button" className="text-sm underline underline-offset-4" onClick={() => void list.refetch()}>Try again</button>
          </div>
        ) : (
          <>
            {list.data.unreadable > 0 ? <Notice kind="info">{list.data.unreadable} saved design{list.data.unreadable === 1 ? '' : 's'} could not be read (unsupported or damaged data) and {list.data.unreadable === 1 ? 'is' : 'are'} not shown.</Notice> : null}
            {del.isError ? <Notice kind="error">{del.error.message}</Notice> : null}
            {rename.isError ? <Notice kind="error">{rename.error.message}</Notice> : null}
            {copy.isError ? <Notice kind="error">{copy.error.message}</Notice> : null}
            {list.data.designs.length >= DESIGN_MAX_PER_USER ? <Notice kind="info">You have reached the limit of {DESIGN_MAX_PER_USER} designs. Delete some to save new ones.</Notice> : null}
            {list.data.designs.length === 0 ? (
              <p className="text-sm text-gray-600">You have no saved designs yet.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {list.data.designs.map((d) => (
                  <li key={d.id} className="space-y-2 border border-gray-200 p-2">
                    <Link to={`/studio/${d.id}`} aria-label={`Open ${d.title}`}>
                      <ScenePreview spec={d.spec} alt={`${d.title}, front view`} className="aspect-[4/5] w-full object-contain" />
                    </Link>
                    <div>
                      {renameId === d.id ? (
                        <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); rename.mutate({ id: d.id, title: draft }); }}>
                          <label className="sr-only" htmlFor={`rename-${d.id}`}>Design name</label>
                          <input id={`rename-${d.id}`} value={draft} maxLength={TITLE_MAX_LENGTH} autoFocus onChange={(e) => setDraft(e.target.value)} className="min-w-0 flex-1 border border-gray-200 bg-paper px-2 py-1 text-sm" />
                          <SmallButton type="submit" disabled={rename.isPending}>{rename.isPending ? 'Saving…' : 'Save'}</SmallButton>
                          <SmallButton onClick={() => setRenameId(null)}>Cancel</SmallButton>
                        </form>
                      ) : <p className="truncate font-medium">{d.title}</p>}
                      <p className="text-xs text-gray-600">{getTemplate(d.templateId)?.name ?? d.templateId} · edited {new Date(d.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</p>
                    </div>
                    {confirmId === d.id ? (
                      <div className="flex flex-wrap gap-2">
                        <SmallButton className="border-danger text-danger" disabled={del.isPending} onClick={() => del.mutate(d.id)}>{del.isPending ? 'Deleting…' : 'Yes, delete'}</SmallButton>
                        <SmallButton onClick={() => setConfirmId(null)}>Cancel</SmallButton>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <Link to={`/studio/${d.id}`} className="border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50">Open</Link>
                        <SmallButton onClick={() => { setRenameId(d.id); setDraft(d.title); rename.reset(); }}>Rename</SmallButton>
                        <SmallButton disabled={copy.isPending || list.data.designs.length >= DESIGN_MAX_PER_USER} onClick={() => copy.mutate(d.id)}>{copy.isPending && copy.variables === d.id ? 'Copying…' : 'Duplicate'}</SmallButton>
                        <SmallButton onClick={() => setConfirmId(d.id)}>Delete</SmallButton>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </PageShell>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getUserAsset } from '@/features/assets/assetApi';
import { parseAssetId } from '@/features/assets/assetId';
import { useAssetImages } from '@/features/assets/useUserAssets';
import { planApplyFromId, planApplyFromLink } from '@/features/library/applyLibraryItem';
import { LibraryPanel } from '@/features/library/LibraryPanel';
import type { ViewId } from '@/shared/schemas/designSpec';
import { Notice, PrimaryButton } from '@/shared/ui/ui';
import { AiPanel } from './components/AiPanel';
import { SmallButton } from './components/controls';
import { downloadText } from './components/download';
import { EditPanel } from './components/EditPanel';
import { EditorCanvas } from './components/EditorCanvas';
import { GarmentPanel } from './components/GarmentPanel';
import { newElementId } from './model/editorState';
import { useEditorStore } from './model/editorStore';
import { buildScene } from './model/scene';
import { fileSlug, sceneToSvg } from './model/svg';
import { DEFAULT_TEMPLATE_ID, availableViews } from './model/templates';
import { getDesign } from './persistence/designApi';
import { useDesignSave } from './persistence/useDesignSave';

type PanelId = 'garment' | 'library' | 'edit' | 'ai';
const PANELS: { id: PanelId; label: string }[] = [
  { id: 'garment', label: 'Garment' },
  { id: 'library', label: 'Library' },
  { id: 'edit', label: 'Edit' },
  { id: 'ai', label: 'AI' },
];
const VIEW_LABELS: Record<ViewId, string> = { front: 'Front', back: 'Back', side: 'Side' };

export function EditorPage() {
  const { designId } = useParams();
  const [params] = useSearchParams();
  const templateParam = params.get('template');
  const navigate = useNavigate();
  const state = useEditorStore((s) => s.state);
  const dispatch = useEditorStore((s) => s.dispatch);
  const [panel, setPanel] = useState<PanelId>('garment');
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // ----- load or start a design -----
  const needsLoad = designId !== undefined && state.designId !== designId;
  const loaded = useQuery({ queryKey: ['design', designId], queryFn: () => getDesign(designId ?? ''), enabled: needsLoad, retry: false, staleTime: 0, gcTime: 0 });

  useEffect(() => {
    if (designId !== undefined) return;
    dispatch({ type: 'newDesign', templateId: templateParam ?? DEFAULT_TEMPLATE_ID });
    // A link from the Asset Library (/studio?add=part:pocket/patch or /studio?add=asset:<uuid>) starts the design with that component already in it.
    const addParam = params.get('add');
    if (addParam !== null) {
      const { state: st } = useEditorStore.getState();
      if (parseAssetId(addParam)?.source === 'user') {
        // An uploaded image has to be looked up first; the design opens meanwhile and the image is added as soon as it is found.
        void planApplyFromLink(st.spec, st.view, addParam, newElementId(), getUserAsset)
          .then((plan) => {
            if (!plan) { setLinkNotice('That image could not be found. It may have been deleted, or it belongs to another account.'); return; }
            for (const action of plan.actions) dispatch(action);
            if (plan.selectId) dispatch({ type: 'select', id: plan.selectId });
          })
          .catch(() => setLinkNotice('That image could not be opened. Please try again.'));
      } else {
        const plan = planApplyFromId(st.spec, st.view, addParam, newElementId());
        if (plan) {
          for (const action of plan.actions) dispatch(action);
          if (plan.selectId) dispatch({ type: 'select', id: plan.selectId });
        }
      }
      navigate(`/studio?template=${st.spec.templateId}`, { replace: true });
    }
  }, [designId, templateParam, dispatch]);

  useEffect(() => {
    const d = loaded.data;
    if (d && designId === d.id && useEditorStore.getState().state.designId !== d.id) dispatch({ type: 'loadDesign', id: d.id, title: d.title, spec: d.spec, revision: d.revision });
  }, [loaded.data, designId, dispatch]);

  // ----- saving (manual, autosave, save as copy, final save on leaving; see persistence/useDesignSave.ts) -----
  const { status, savedAt, dirty, save, saveAsCopy, saving, conflict, canSave } = useDesignSave({ routeDesignId: designId, ready: !needsLoad });

  // Keyboard shortcuts: undo/redo, delete, nudge (ignored while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      const st = useEditorStore.getState().state;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        dispatch({ type: 'redo' });
      } else if (st.selectedId && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        dispatch({ type: 'removeElement', id: st.selectedId });
      } else if (st.selectedId && e.key.startsWith('Arrow')) {
        const el = Object.values(st.spec.views).flatMap((v) => v.elements).find((x) => x.id === st.selectedId);
        if (!el || el.locked) return;
        e.preventDefault();
        const step = e.shiftKey ? 0.02 : 0.005;
        const patch = e.key === 'ArrowLeft' ? { x: el.x - step } : e.key === 'ArrowRight' ? { x: el.x + step } : e.key === 'ArrowUp' ? { y: el.y - step } : { y: el.y + step };
        dispatch({ type: 'updateElement', id: el.id, patch, key: `${el.id}:nudge` });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  // Uploaded pictures used in this view (loaded once, then embedded in the scene so canvas, export and thumbnails agree).
  const images = useAssetImages(state.spec, state.view);
  const scene = useMemo(() => buildScene(state.spec, state.view, images.lookup), [state.spec, state.view, images.lookup]);
  const views = availableViews(state.spec.templateId);

  if (needsLoad) {
    return (
      <main className="mx-auto max-w-md px-6 py-24">
        {loaded.isError ? (
          <div className="space-y-4">
            <Notice kind="error">{loaded.error.message}</Notice>
            <Link className="underline underline-offset-4" to="/designs">Back to my designs</Link>
          </div>
        ) : (
          <p role="status" className="text-gray-600">Opening your design…</p>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 pb-4">
        <Link to="/designs" className="text-sm underline underline-offset-4">My designs</Link>
        <label className="sr-only" htmlFor="design-title">Design name</label>
        <input id="design-title" value={state.title} maxLength={120} onChange={(e) => dispatch({ type: 'setTitle', title: e.target.value })} className="min-w-0 flex-1 border border-gray-200 bg-paper px-3 py-2 font-medium sm:max-w-sm" />
        <div className="flex flex-wrap items-center gap-2">
          <SmallButton onClick={() => dispatch({ type: 'undo' })} disabled={state.past.length === 0}>Undo</SmallButton>
          <SmallButton onClick={() => dispatch({ type: 'redo' })} disabled={state.future.length === 0}>Redo</SmallButton>
          <SmallButton onClick={() => downloadText(`${fileSlug(state.title)}-${state.view}.svg`, sceneToSvg(scene, '#FFFFFF'), 'image/svg+xml')} disabled={scene.problem !== undefined || images.pending > 0}>Export SVG</SmallButton>
          <SmallButton onClick={saveAsCopy} disabled={saving || state.designId === null}>Save as copy</SmallButton>
          <PrimaryButton type="button" className="!w-auto !px-5 !py-2" disabled={!canSave} onClick={save}>
            {saving ? 'Saving…' : 'Save'}
          </PrimaryButton>
        </div>
      </div>
      <div className="mt-3 min-h-6 text-sm" aria-live="polite">
        {status.kind === 'error' ? (
          <div className="space-y-2">
            <Notice kind="error">{status.message}</Notice>
            {status.limit ? <Link className="text-sm underline underline-offset-4" to="/designs">Open My designs to delete a design</Link> : null}
            {conflict && state.designId ? <Link className="text-sm underline underline-offset-4" reloadDocument to={`/studio/${state.designId}`}>Reload the latest saved version (discards the changes in this window)</Link> : null}
          </div>
        ) : saving ? <span className="text-gray-600">Saving…</span> : dirty ? <span className="text-gray-600">Unsaved changes: saving automatically…</span> : state.designId ? <span className="text-gray-600">All changes saved{savedAt ? ` at ${savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}</span> : null}
      </div>

      <div className="mt-2 space-y-2 text-sm" aria-live="polite">
        {linkNotice ? <Notice kind="error">{linkNotice}</Notice> : null}
        {images.pending > 0 ? <span className="text-gray-600">Loading your images… export is available when they are ready.</span> : null}
        {images.failed > 0 ? <Notice kind="error">{images.failed === 1 ? 'An image in this view could not be loaded and is shown as an empty frame.' : `${images.failed} images in this view could not be loaded and are shown as empty frames.`}</Notice> : null}
        {images.missing > 0 ? <Notice kind="info">{images.missing === 1 ? 'An image in this view is no longer in your library (deleted or from another account). It is shown as an empty frame.' : `${images.missing} images in this view are no longer in your library. They are shown as empty frames.`}</Notice> : null}
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-label="Design canvas" className="min-w-0">
          <div role="group" aria-label="View" className="mb-3 flex gap-2">
            {views.map((v) => (
              <button key={v} type="button" aria-pressed={state.view === v} onClick={() => dispatch({ type: 'setView', view: v })} className={`border px-4 py-2 text-sm ${state.view === v ? 'border-ink bg-ink text-paper' : 'border-gray-200'}`}>
                {VIEW_LABELS[v]}
              </button>
            ))}
          </div>
          <div ref={canvasRef} className="mx-auto w-full max-w-[560px] border border-gray-200 bg-gray-50">
            {scene.problem ? (
              <p className="p-8 text-sm text-gray-600">{scene.problem === 'unknown-template' ? 'This design uses a garment that is not available in this version.' : 'This garment has no such view.'}</p>
            ) : (
              <EditorCanvas
                scene={scene} selectedId={state.selectedId}
                onSelect={(id, fromCanvas) => { dispatch({ type: 'select', id }); if (fromCanvas && id) setPanel('edit'); }}
                onTransform={(id, patch) => dispatch({ type: 'updateElement', id, patch })}
              />
            )}
          </div>
          <p className="mt-2 text-center text-xs text-gray-600">Drag parts to move them. Use the handles to resize and rotate. Undo with Ctrl/Cmd+Z.</p>
        </section>

        <aside aria-label="Editor tools" className="min-w-0">
          <div role="tablist" aria-label="Tools" className="mb-4 grid grid-cols-4 border border-gray-200">
            {PANELS.map((p) => (
              <button key={p.id} id={`tab-${p.id}`} role="tab" type="button" aria-selected={panel === p.id} aria-controls={`panel-${p.id}`} onClick={() => setPanel(p.id)} className={`px-2 py-3 text-sm ${panel === p.id ? 'bg-ink text-paper' : 'hover:bg-gray-50'}`}>
                {p.label}
              </button>
            ))}
          </div>
          <div id={`panel-${panel}`} role="tabpanel" aria-labelledby={`tab-${panel}`} className="max-h-none lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto lg:pr-2">
            {panel === 'garment' ? <GarmentPanel /> : panel === 'library' ? <LibraryPanel /> : panel === 'edit' ? <EditPanel /> : <AiPanel />}
          </div>
        </aside>
      </div>
    </main>
  );
}

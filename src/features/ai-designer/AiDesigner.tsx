import { useMemo, useState } from 'react';
import { Notice, PrimaryButton } from '@/shared/ui/ui';
import { SmallButton } from '@/features/editor/components/controls';
import type { DesignSpec } from '@/shared/schemas/designSpec';
import { listAssets } from './assets/assetRegistry';
import type { SavedGeneration } from './api/designerApi';
import type { DesignerStatus } from './api/designerTypes';
import { AttributesPanel } from './components/AttributesPanel';
import { MappingReportPanel } from './components/MappingReportPanel';
import { PromptPanel } from './components/PromptPanel';
import { VisualPanel } from './components/VisualPanel';
import { describeBrief } from './model/briefEdit';
import { designTitleFromBrief } from './model/briefToSpec';
import { useDesigner } from './model/useDesigner';

export type StatusView = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: DesignerStatus };
export interface HistoryView { loading: boolean; error: string | null; items: SavedGeneration[] }
export interface OpenInEditorArgs { spec: DesignSpec; title: string; generationId: string | null; existingDesignId: string | null }

interface Props {
  status: StatusView;
  history: HistoryView;
  /** Saves the design (or reuses the one already saved) and opens the 2D editor. Resolves with the design id; rejects with a user-facing message. */
  onOpenInEditor: (args: OpenInEditorArgs) => Promise<string>;
}

/**
 * The AI Designer screen. It has no router or data-fetching dependencies of its own: the route wrapper gives it the
 * service status, the history and the "open in editor" action, which keeps the screen testable in a plain browser page.
 */
export function AiDesigner({ status, history, onOpenInEditor }: Props) {
  const d = useDesigner();
  const { state, mapping } = d;
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const fabrics = useMemo(() => listAssets().filter((a) => a.type === 'fabric'), []);

  const ready = status.state === 'ready' ? status.data : null;
  const textUnavailable =
    status.state === 'loading' ? 'Checking the AI service…'
    : status.state === 'error' ? `Could not reach the AI service: ${status.message}`
    : !ready?.features.interpretation ? 'The AI Designer is not configured on this server. An administrator needs to set ANTHROPIC_API_KEY and AI_MODEL. Nothing is simulated while it is off.'
    : null;
  const imageUnavailable =
    status.state !== 'ready' ? null
    : !ready?.features.visualization ? 'Image generation is not configured on this server (OPENAI_API_KEY is missing). You can still describe, edit and open your design in the 2D editor. Nothing is simulated while it is off.'
    : null;

  async function openInEditor() {
    if (!mapping?.ok || !state.brief) return;
    setOpening(true);
    setOpenError(null);
    try {
      const specKey = JSON.stringify(mapping.spec);
      const existing = state.saved && state.saved.specKey === specKey ? state.saved.designId : null;
      const designId = await onOpenInEditor({ spec: mapping.spec, title: designTitleFromBrief(state.brief), generationId: state.visual.current?.id ?? null, existingDesignId: existing });
      d.dispatch({ type: 'markSaved', designId, specKey });
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : 'Could not open the editor.');
      setOpening(false);
    }
  }

  const hasBrief = state.brief !== null;
  return (
    <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6">
      <header className="mb-6 space-y-2">
        <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl">AI Designer</h1>
        <p className="max-w-2xl text-gray-600">Describe a garment in your own words. The AI turns it into a structured design, draws a concept image, and lets you keep editing in the 2D editor.</p>
      </header>

      {hasBrief ? (
        <div className="mb-6 flex flex-wrap items-center gap-2 border-y border-gray-200 py-3">
          <p className="mr-auto min-w-0 flex-1 break-words text-sm font-medium" data-testid="brief-summary">{state.brief?.summary}</p>
          <SmallButton onClick={() => d.dispatch({ type: 'undo' })} disabled={state.past.length === 0}>Undo</SmallButton>
          <SmallButton onClick={() => d.dispatch({ type: 'redo' })} disabled={state.future.length === 0}>Redo</SmallButton>
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="contents lg:block lg:space-y-8">
          <div className="order-1 lg:order-none">
            <PromptPanel
              prompt={state.prompt} onChange={(v) => d.dispatch({ type: 'setPrompt', prompt: v })} onSubmit={() => void d.submitPrompt()} onCancel={d.cancelText}
              onReset={() => d.dispatch({ type: 'reset' })} loading={state.text.status === 'loading'} error={state.text.error} hasBrief={hasBrief} unavailable={textUnavailable}
            />
          </div>
          {state.brief ? (
            <div className="order-3 space-y-6 lg:order-none">
              <section aria-labelledby="understood-h" className="space-y-2">
                <h2 id="understood-h" className="text-sm font-semibold">What the AI understood</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border border-gray-200 p-3 text-sm" data-testid="brief-table">
                  {describeBrief(state.brief).map((r) => (
                    <div key={r.label} className="contents"><dt className="text-gray-600">{r.label}</dt><dd className="break-words">{r.value}</dd></div>
                  ))}
                </dl>
                {state.brief.notes ? <p className="text-xs text-gray-600">Note from the AI: {state.brief.notes}</p> : null}
              </section>
              <AttributesPanel brief={state.brief} fabrics={fabrics} onEdit={d.edit} />
            </div>
          ) : null}
        </div>

        <div className="contents lg:block lg:space-y-8">
          <div className="order-2 lg:order-none">
            <VisualPanel
              visual={state.visual} hasBrief={hasBrief} stale={d.stale} unavailable={imageUnavailable}
              onGenerate={() => void d.generate()} onCancel={d.cancelVisual}
              onImageError={(g) => void d.refreshImage(g.id, g.imagePath)}
              onPick={(g) => d.dispatch({ type: 'visualDone', generation: g, briefKey: state.visual.briefKey ?? '' })}
            />
          </div>
          {mapping ? (
            <div className="order-4 space-y-4 lg:order-none">
              {mapping.ok ? (
                <>
                  <MappingReportPanel spec={mapping.spec} report={mapping.report} />
                  <div className="space-y-2">
                    {openError ? <Notice kind="error">{openError}</Notice> : null}
                    <PrimaryButton type="button" disabled={opening} onClick={() => void openInEditor()}>{opening ? 'Opening the editor…' : 'Open in 2D editor'}</PrimaryButton>
                    <p className="text-xs text-gray-600">Saves the design to your account and opens it in the editor, where you can move, resize, recolor and add parts.</p>
                  </div>
                </>
              ) : <Notice kind="error">{mapping.message}</Notice>}
            </div>
          ) : null}
        </div>
      </div>

      <section aria-labelledby="hist-h" className="mt-12 space-y-3 border-t border-gray-200 pt-6">
        <h2 id="hist-h" className="text-sm font-semibold">Your earlier visuals</h2>
        {history.loading ? <p role="status" className="text-sm text-gray-600">Loading…</p>
          : history.error ? <Notice kind="error">{history.error}</Notice>
          : history.items.length === 0 ? <p className="text-sm text-gray-600">Generated visuals are saved to your account and appear here.</p>
          : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {history.items.map((g) => (
                <li key={g.id} className="space-y-2 border border-gray-200 p-2">
                  <img src={g.imageUrl} alt={`Earlier visual: ${g.brief.summary}`} className="aspect-square w-full object-cover" loading="lazy" />
                  <p className="line-clamp-2 text-xs text-gray-600">{g.brief.summary}</p>
                  <SmallButton className="w-full" onClick={() => d.restore(g)}>Continue from this</SmallButton>
                </li>
              ))}
            </ul>
          )}
      </section>
    </main>
  );
}

import { Notice, PrimaryButton } from '@/shared/ui/ui';
import { SmallButton } from '@/features/editor/components/controls';
import type { DesignerState } from '../model/designerState';
import type { Generation } from '../api/designerTypes';

interface Props {
  visual: DesignerState['visual'];
  hasBrief: boolean;
  stale: boolean;
  /** Reason image generation is unavailable (not configured), or null when it can be used. */
  unavailable: string | null;
  onGenerate: () => void;
  onCancel: () => void;
  onImageError: (g: Generation) => void;
  onPick: (g: Generation) => void;
}

/** The AI-made image. It only ever shows what the image model returned; with no image it says so. */
export function VisualPanel({ visual, hasBrief, stale, unavailable, onGenerate, onCancel, onImageError, onPick }: Props) {
  const { status, error, current, gallery } = visual;
  const loading = status === 'loading';
  return (
    <section aria-labelledby="visual-h" className="space-y-3">
      <h2 id="visual-h" className="text-sm font-semibold">AI visual</h2>
      <div className="relative flex aspect-square w-full items-center justify-center border border-gray-200 bg-gray-50" aria-busy={loading}>
        {current ? (
          <img src={current.imageUrl} alt="AI-generated concept of your garment" className={`h-full w-full object-contain ${loading ? 'opacity-40' : ''}`} onError={() => onImageError(current)} />
        ) : (
          <p className="max-w-xs px-6 text-center text-sm text-gray-600">
            {!hasBrief ? 'Describe a garment first. The AI image appears here.' : unavailable ? 'Image generation is not available on this server.' : 'No image yet. Generate a visual of your design.'}
          </p>
        )}
        {loading ? (
          <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-paper/80 text-sm">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-ink" aria-hidden="true" />
            <span>Generating your visual… this can take up to a minute.</span>
            <SmallButton onClick={onCancel}>Cancel</SmallButton>
          </div>
        ) : null}
      </div>
      {loading ? <p className="text-xs text-gray-600">Cancel stops waiting here; the server may still finish and count the request.</p> : null}
      {stale && !loading ? <Notice kind="info">This image was made before your latest changes. Generate again to match them.</Notice> : null}
      {unavailable && hasBrief ? <Notice kind="info">{unavailable}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
      {hasBrief ? (
        <PrimaryButton type="button" className="!py-2.5" disabled={loading || unavailable !== null} onClick={onGenerate}>
          {loading ? 'Generating…' : current ? 'Generate again' : 'Generate visual'}
        </PrimaryButton>
      ) : null}
      {current?.imagePrompt ? (
        <details className="text-xs text-gray-600">
          <summary className="cursor-pointer">What was sent to the image model</summary>
          <p className="mt-2 whitespace-pre-wrap break-words">{current.imagePrompt}</p>
          <p className="mt-1">Model: {current.provider} / {current.model}</p>
        </details>
      ) : null}
      {gallery.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium">Earlier results in this session</p>
          <ul className="flex gap-2 overflow-x-auto pb-1">
            {gallery.map((g, i) => (
              <li key={g.id} className="shrink-0">
                <button type="button" onClick={() => onPick(g)} aria-label={`Use earlier result ${i + 1}`} className="block border border-gray-200 hover:border-ink">
                  <img src={g.imageUrl} alt="" className="h-20 w-20 object-cover" loading="lazy" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

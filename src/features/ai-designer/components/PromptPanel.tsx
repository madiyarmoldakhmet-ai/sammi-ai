import { Notice, PrimaryButton, TextareaField } from '@/shared/ui/ui';
import { SmallButton } from '@/features/editor/components/controls';
import { MAX_PROMPT } from '../api/designerTypes';

/** Examples in several languages: the AI reads any language, and the chips show that. Clicking one only fills the box. */
export const EXAMPLES = [
  'Oversized black hoodie with a kangaroo pocket',
  'Бордовое льняное платье без рукавов, длинное, с поясом',
  'White button-up shirt, slim fit, mandarin collar, two chest pockets',
  'Қара джинсы, түзу пішін, екі артқы қалта',
] as const;

interface Props {
  prompt: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onReset: () => void;
  loading: boolean;
  error: string | null;
  hasBrief: boolean;
  /** Set when the text AI is not available; the box is disabled and this is shown instead of a button. */
  unavailable: string | null;
}

export function PromptPanel({ prompt, onChange, onSubmit, onCancel, onReset, loading, error, hasBrief, unavailable }: Props) {
  return (
    <section aria-labelledby="prompt-h" className="space-y-3">
      <h2 id="prompt-h" className="text-sm font-semibold">{hasBrief ? 'Refine your design' : 'Describe your garment'}</h2>
      {unavailable ? <Notice kind="info">{unavailable}</Notice> : null}
      <TextareaField
        id="designer-prompt" label={hasBrief ? 'What should change?' : 'What would you like to wear?'} value={prompt} maxLength={MAX_PROMPT} rows={4}
        disabled={unavailable !== null || loading} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); onSubmit(); } }}
        hint={hasBrief ? 'For example: "make it dark green and add a zipper". Everything else stays as it is.' : 'Write in any language. Describe the type, color, fabric, fit and details.'}
      />
      <div className="flex items-center justify-between text-xs text-gray-600">
        <span>Ctrl/Cmd+Enter to send</span>
        <span>{prompt.length}/{MAX_PROMPT}</span>
      </div>
      {!hasBrief ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Examples">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" disabled={unavailable !== null || loading} onClick={() => onChange(ex)} className="border border-gray-200 px-3 py-1.5 text-left text-xs hover:bg-gray-50 disabled:opacity-40">{ex}</button>
          ))}
        </div>
      ) : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {loading ? (
          <>
            <p role="status" className="flex-1 self-center text-sm text-gray-600">Understanding your description…</p>
            <SmallButton onClick={onCancel}>Cancel</SmallButton>
          </>
        ) : (
          <>
            <PrimaryButton type="button" className="!w-auto !px-5 !py-2.5 flex-1" disabled={unavailable !== null || prompt.trim() === ''} onClick={onSubmit}>
              {hasBrief ? 'Update design' : 'Create design'}
            </PrimaryButton>
            {hasBrief ? <SmallButton onClick={onReset}>Start over</SmallButton> : null}
          </>
        )}
      </div>
    </section>
  );
}

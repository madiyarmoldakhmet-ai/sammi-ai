import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Notice, PrimaryButton, TextareaField } from '@/shared/ui/ui';
import { changesToActions, describeChange } from '../ai/applySuggestion';
import { fetchAiStatus, requestSuggestions } from '../ai/aiApi';
import { buildSuggestRequest, type Suggestion } from '../ai/aiTypes';
import { newElementId } from '../model/editorState';
import { useEditorStore } from '../model/editorStore';
import { SmallButton } from './controls';

export function AiPanel() {
  const state = useEditorStore((s) => s.state);
  const dispatch = useEditorStore((s) => s.dispatch);
  const status = useQuery({ queryKey: ['ai-status'], queryFn: fetchAiStatus, retry: false });
  const [prompt, setPrompt] = useState('');
  const [results, setResults] = useState<Suggestion[]>([]);
  const [outcome, setOutcome] = useState<Record<number, string>>({});

  const suggest = useMutation({
    mutationFn: () => requestSuggestions(buildSuggestRequest(state.spec, state.view, state.selectedId ? [state.selectedId] : [], prompt)),
    onSuccess: (data) => {
      setResults(data.suggestions);
      setOutcome({});
    },
  });

  function apply(index: number, s: Suggestion) {
    const { actions, skipped } = changesToActions(state.spec, s.changes, newElementId);
    if (actions.length === 0) {
      setOutcome((o) => ({ ...o, [index]: `Nothing could be applied. ${skipped.join('; ')}` }));
      return;
    }
    dispatch({ type: 'batch', actions });
    setOutcome((o) => ({ ...o, [index]: `Applied ${actions.length} change${actions.length === 1 ? '' : 's'} as one step (Undo reverts it).${skipped.length ? ` Skipped: ${skipped.join('; ')}.` : ''}` }));
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-600">The editor works fully without AI. This panel only uses the AI service when the server has it configured.</p>

      <section aria-labelledby="sug-h" className="space-y-3">
        <h3 id="sug-h" className="text-sm font-semibold">
          Design suggestions
        </h3>
        {status.isPending ? (
          <p role="status" className="text-sm text-gray-600">Checking the AI service…</p>
        ) : status.isError ? (
          <Notice kind="error">Could not reach the AI service status: {status.error.message}</Notice>
        ) : !status.data.features.suggestions ? (
          <Notice kind="info">AI suggestions are not configured on this server. An administrator needs to set ANTHROPIC_API_KEY and AI_MODEL. Nothing is simulated while it is off.</Notice>
        ) : (
          <div className="space-y-4">
            <TextareaField
              id="ai-prompt" label="What would you like? (optional)" value={prompt} maxLength={500} onChange={(e) => setPrompt(e.target.value)}
              hint={state.selectedId ? 'The part you selected is sent along, so you can say "make this bigger".' : 'Select a part first to ask about it specifically.'}
            />
            <PrimaryButton type="button" disabled={suggest.isPending} onClick={() => suggest.mutate()}>
              {suggest.isPending ? 'Thinking…' : 'Get suggestions'}
            </PrimaryButton>
            {suggest.isError ? <Notice kind="error">{suggest.error.message}</Notice> : null}
            <ul className="space-y-4">
              {results.map((s, i) => (
                <li key={`${i}-${s.title}`} className="space-y-2 border border-gray-200 p-3">
                  <p className="font-medium">{s.title}</p>
                  {s.rationale ? <p className="text-sm text-gray-600">{s.rationale}</p> : null}
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {s.changes.map((c, k) => (
                      <li key={k}>{describeChange(c)}</li>
                    ))}
                  </ul>
                  {outcome[i] ? <p role="status" className="text-sm">{outcome[i]}</p> : null}
                  <SmallButton onClick={() => apply(i, s)} disabled={s.changes.length === 0}>Apply to my design</SmallButton>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="viz-h" className="space-y-2">
        <h3 id="viz-h" className="text-sm font-semibold">
          Visualization
        </h3>
        <p className="text-sm text-gray-600">Describe a garment in words and get an AI concept image plus an editable design in the AI Designer. Your current editor design is not changed.</p>
        <Link to="/ai-designer" className="inline-block border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50">Open AI Designer</Link>
      </section>
    </div>
  );
}

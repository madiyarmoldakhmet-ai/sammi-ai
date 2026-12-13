import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import type { DesignBrief } from '@/shared/schemas/designBrief';
import { ApiClientError } from '@/shared/lib/apiClient';
import { generateVisual, interpretDescription, signedImageUrl, type SavedGeneration } from '../api/designerApi';
import { buildInterpretRequest, MAX_PROMPT } from '../api/designerTypes';
import { briefKey, designerReducer, initialDesignerState, isVisualStale } from './designerState';
import { briefToDesignSpec } from './briefToSpec';

/** Short user-facing text for a failed request. Server messages are already safe; network and abort cases are handled here. */
export function describeError(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Try again.';
}
const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

/**
 * Orchestrates the AI Designer: calls the server routes, keeps the session state (designerState.ts) and derives the
 * editor preview (briefToDesignSpec) from the current brief. Cancelling stops WAITING in the browser; the server may still
 * finish the request, and it still counts against the hourly limit.
 */
export function useDesigner() {
  const [state, dispatch] = useReducer(designerReducer, undefined, initialDesignerState);
  const textAbort = useRef<AbortController | null>(null);
  const visualAbort = useRef<AbortController | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => () => { textAbort.current?.abort(); visualAbort.current?.abort(); }, []);

  /** Describe a new garment, or (when a brief exists) refine the current one with the text in the box. */
  const submitPrompt = useCallback(async () => {
    const s = stateRef.current;
    const text = s.prompt.trim();
    if (text === '' || s.text.status === 'loading') return;
    const ctrl = new AbortController();
    textAbort.current = ctrl;
    dispatch({ type: 'interpretStart' });
    try {
      const brief = await interpretDescription(buildInterpretRequest(text, s.brief), ctrl.signal);
      dispatch({ type: 'interpretDone', brief, prompt: text.slice(0, MAX_PROMPT) });
    } catch (err) {
      if (isAbort(err)) dispatch({ type: 'interpretCancel' });
      else dispatch({ type: 'interpretFail', message: describeError(err) });
    }
  }, []);

  const cancelText = useCallback(() => textAbort.current?.abort(), []);

  /** Draws (or redraws) the visual for the CURRENT brief. Every call is a new generation; earlier images stay in the gallery. */
  const generate = useCallback(async () => {
    const s = stateRef.current;
    if (!s.brief || s.visual.status === 'loading') return;
    const key = briefKey(s.brief);
    const ctrl = new AbortController();
    visualAbort.current = ctrl;
    dispatch({ type: 'visualStart' });
    try {
      const generation = await generateVisual({ brief: s.brief, ...(s.firstPrompt ? { prompt: s.firstPrompt } : {}), ...(s.saved ? { designId: s.saved.designId } : {}) }, ctrl.signal);
      dispatch({ type: 'visualDone', generation, briefKey: key });
    } catch (err) {
      if (isAbort(err)) dispatch({ type: 'visualCancel' });
      else dispatch({ type: 'visualFail', message: describeError(err) });
    }
  }, []);

  const cancelVisual = useCallback(() => visualAbort.current?.abort(), []);

  /** Signed image links last an hour; when one stops working, ask for a fresh one once. */
  const refreshImage = useCallback(async (id: string, imagePath: string) => {
    try {
      const imageUrl = await signedImageUrl(imagePath);
      dispatch({ type: 'refreshUrl', id, imageUrl, imageUrlExpiresAt: new Date(Date.now() + 3_600_000).toISOString() });
    } catch {
      dispatch({ type: 'visualFail', message: 'This image could not be opened any more. Generate it again.' });
    }
  }, []);

  const restore = useCallback((g: SavedGeneration) => {
    dispatch({
      type: 'useGeneration', brief: g.brief, firstPrompt: g.prompt ?? '',
      generation: { id: g.id, imagePath: g.imagePath, imageUrl: g.imageUrl, imageUrlExpiresAt: new Date(Date.now() + 3_500_000).toISOString(), provider: 'stored', model: 'stored', imagePrompt: '', createdAt: g.createdAt },
    });
  }, []);

  const edit = useCallback((key: string, brief: DesignBrief) => dispatch({ type: 'edit', key, brief }), []);

  // The editor preview is derived, never stored: it always matches the current brief.
  const mapping = useMemo(() => {
    if (!state.brief) return null;
    try {
      return { ok: true as const, ...briefToDesignSpec(state.brief) };
    } catch (err) {
      return { ok: false as const, message: describeError(err) };
    }
  }, [state.brief]);

  return { state, dispatch, mapping, stale: isVisualStale(state), submitPrompt, cancelText, generate, cancelVisual, refreshImage, restore, edit };
}

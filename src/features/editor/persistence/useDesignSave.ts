import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { isDirty } from '../model/editorState';
import { useEditorStore } from '../model/editorStore';
import { createDesign, readDesignState, updateDesign } from './designApi';
import { AUTOSAVE_DELAY_MS, shouldAutosave, validateTitle } from './designManagement';
import { SaveCoordinator, type CoordinatorEnv, type SaveStatus } from './saveCoordinator';

export type { SaveStatus } from './saveCoordinator';

interface Options {
  /** The id in the URL (undefined on /studio). */
  routeDesignId: string | undefined;
  /** False while the design named in the URL is still being opened: nothing may be saved then. */
  ready: boolean;
}

/**
 * Connects the saving rules (SaveCoordinator: one save at a time, lost-response check, no write without changes, errors per
 * design) to React: editor store, router, query cache and the autosave timer.
 */
export function useDesignSave({ routeDesignId, ready }: Options) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const dispatch = useEditorStore((s) => s.dispatch);
  const spec = useEditorStore((s) => s.state.spec);
  const title = useEditorStore((s) => s.state.title);
  const designId = useEditorStore((s) => s.state.designId);
  const dirty = useEditorStore((s) => isDirty(s.state));

  const [status, setStatus] = useState<SaveStatus>({ kind: 'idle' });
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const mounted = useRef(true);

  // The coordinator is created once; everything it needs from React is read through this ref, so it is never stale.
  const live = useRef({ userId: user?.id ?? null, routeDesignId, dispatch, navigate, queryClient });
  live.current = { userId: user?.id ?? null, routeDesignId, dispatch, navigate, queryClient };

  const coordinatorRef = useRef<SaveCoordinator | null>(null);
  if (coordinatorRef.current === null) {
    const env: CoordinatorEnv = {
      api: { create: createDesign, update: updateDesign, read: readDesignState },
      ownerId: () => live.current.userId,
      state: () => {
        const st = useEditorStore.getState().state;
        return { designId: st.designId, revision: st.revision, title: st.title, spec: st.spec, dirty: isDirty(st) };
      },
      route: () => live.current.routeDesignId,
      mounted: () => mounted.current,
      onStatus: (s) => { if (mounted.current) setStatus(s); },
      onSaved: (result, snap, mode) => {
        const cur = useEditorStore.getState().state;
        const stillShowing = cur.designId === snap.designId;
        // Only update the editor if it still shows the design that was saved (the person may have moved on meanwhile).
        if (stillShowing) {
          const typedMeanwhile = mode === 'save' && cur.title.trim() !== snap.title.trim();
          live.current.dispatch({ type: 'markSaved', id: result.id, title: result.title, spec: snap.spec, revision: result.revision, keepTitle: typedMeanwhile });
        }
        void live.current.queryClient.invalidateQueries({ queryKey: ['designs'] });
        live.current.queryClient.removeQueries({ queryKey: ['design', result.id] });
        if (mounted.current) setSavedAt(new Date());
        return stillShowing;
      },
      navigate: (id) => live.current.navigate(`/studio/${id}`, { replace: true }),
    };
    coordinatorRef.current = new SaveCoordinator(env);
  }
  const coordinator = coordinatorRef.current;

  const save = useCallback(() => coordinator.request('save'), [coordinator]);
  const saveAsCopy = useCallback(() => coordinator.request('copy'), [coordinator]);

  // Another design is shown (opened, created, or a copy was made): an old error or doubt must not follow the person.
  useEffect(() => { coordinator.reset(); }, [designId, coordinator]);

  // Autosave: a short quiet time after the last edit. Stays off after a failure until the content changes, and after a conflict.
  const conflict = status.kind === 'error' && status.conflict;
  useEffect(() => {
    if (!shouldAutosave({
      dirty, signedIn: user !== null, ready, saving: status.kind === 'saving', failedForThisContent: coordinator.failedFor(spec, title),
      conflict, titleValid: validateTitle(title).ok,
    })) return;
    const t = window.setTimeout(() => coordinator.request('save', true), AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [coordinator, dirty, spec, title, user, ready, status.kind, conflict]);

  // Leaving the editor (or opening another design) with unsaved changes: save them now instead of dropping them.
  useEffect(() => {
    mounted.current = true;
    return () => {
      if (isDirty(useEditorStore.getState().state) && !coordinator.hasFailed) coordinator.request('save', true);
    };
  }, [routeDesignId, coordinator]);
  useEffect(() => () => { mounted.current = false; }, []);

  // Closing the tab: a save cannot be awaited here, so the browser's own warning is the guard.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const saving = status.kind === 'saving';
  /** The Save button does something: there are changes, or the design has no row yet. */
  const canSave = !saving && (dirty || designId === null);
  return { status, savedAt, dirty, save, saveAsCopy, saving, conflict, canSave };
}

import type { DesignBrief } from '@/shared/schemas/designBrief';
import type { Generation } from '../api/designerTypes';

/**
 * State of one AI Designer session as a pure reducer (tested without a browser). Network calls live in useDesigner.ts;
 * this file only decides what the screen shows after each event.
 */

export const BRIEF_HISTORY_LIMIT = 30;
export const GALLERY_LIMIT = 8;

export interface DesignerState {
  /** Text in the input box. */
  prompt: string;
  /** The first description of this design; stored with generated images. */
  firstPrompt: string;
  brief: DesignBrief | null;
  past: DesignBrief[];
  future: DesignBrief[];
  /** Merges rapid edits of the same field (a color picker drag) into one undo step. */
  lastEditKey: string | null;
  text: { status: 'idle' | 'loading' | 'error'; error: string | null };
  visual: {
    status: 'idle' | 'loading' | 'error';
    error: string | null;
    current: Generation | null;
    /** The brief (as a string) the current image was made from; the image is "outdated" when the brief moved on. */
    briefKey: string | null;
    /** Earlier images of this session, newest first. */
    gallery: Generation[];
  };
  /** Saved editor design created from this session, and the spec it was created from. */
  saved: { designId: string; specKey: string } | null;
}

export type DesignerAction =
  | { type: 'setPrompt'; prompt: string }
  | { type: 'interpretStart' }
  | { type: 'interpretDone'; brief: DesignBrief; prompt: string }
  | { type: 'interpretFail'; message: string }
  | { type: 'interpretCancel' }
  | { type: 'edit'; key: string; brief: DesignBrief }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'visualStart' }
  | { type: 'visualDone'; generation: Generation; briefKey: string }
  | { type: 'visualFail'; message: string }
  | { type: 'visualCancel' }
  | { type: 'useGeneration'; generation: Generation; brief: DesignBrief; firstPrompt: string }
  | { type: 'refreshUrl'; id: string; imageUrl: string; imageUrlExpiresAt: string }
  | { type: 'markSaved'; designId: string; specKey: string }
  | { type: 'reset' };

export const briefKey = (b: DesignBrief | null): string => (b ? JSON.stringify(b) : '');

export const initialDesignerState = (): DesignerState => ({
  prompt: '', firstPrompt: '', brief: null, past: [], future: [], lastEditKey: null,
  text: { status: 'idle', error: null },
  visual: { status: 'idle', error: null, current: null, briefKey: null, gallery: [] },
  saved: null,
});

/** True when an image exists but the brief was changed after it was made. */
export const isVisualStale = (s: DesignerState): boolean => s.visual.current !== null && s.brief !== null && s.visual.briefKey !== briefKey(s.brief);

function pushBrief(s: DesignerState, next: DesignBrief, key: string | null): DesignerState {
  if (s.brief === null || briefKey(next) === briefKey(s.brief)) return s;
  const merge = key !== null && key === s.lastEditKey;
  const past = merge ? s.past : [...s.past, s.brief].slice(-BRIEF_HISTORY_LIMIT);
  return { ...s, brief: next, past, future: [], lastEditKey: key };
}

export function designerReducer(s: DesignerState, a: DesignerAction): DesignerState {
  switch (a.type) {
    case 'setPrompt':
      return { ...s, prompt: a.prompt };
    case 'interpretStart':
      return { ...s, text: { status: 'loading', error: null } };
    case 'interpretDone': {
      const loaded: DesignerState = { ...s, text: { status: 'idle', error: null }, prompt: '', firstPrompt: s.brief === null ? a.prompt : s.firstPrompt };
      // First answer starts the design; a refinement is an undoable step like any other change.
      return s.brief === null ? { ...loaded, brief: a.brief, past: [], future: [], lastEditKey: null } : pushBrief(loaded, a.brief, null);
    }
    case 'interpretFail':
      return { ...s, text: { status: 'error', error: a.message } };
    case 'interpretCancel':
      return { ...s, text: { status: 'idle', error: null } };
    case 'edit':
      return pushBrief(s, a.brief, a.key);
    case 'undo': {
      const prev = s.past[s.past.length - 1];
      return prev && s.brief ? { ...s, brief: prev, past: s.past.slice(0, -1), future: [s.brief, ...s.future], lastEditKey: null } : s;
    }
    case 'redo': {
      const next = s.future[0];
      return next && s.brief ? { ...s, brief: next, past: [...s.past, s.brief], future: s.future.slice(1), lastEditKey: null } : s;
    }
    case 'visualStart':
      return { ...s, visual: { ...s.visual, status: 'loading', error: null } };
    case 'visualDone': {
      const gallery = s.visual.current ? [s.visual.current, ...s.visual.gallery].slice(0, GALLERY_LIMIT) : s.visual.gallery;
      return { ...s, visual: { status: 'idle', error: null, current: a.generation, briefKey: a.briefKey, gallery } };
    }
    case 'visualFail':
      return { ...s, visual: { ...s.visual, status: 'error', error: a.message } };
    case 'visualCancel':
      return { ...s, visual: { ...s.visual, status: 'idle', error: null } };
    case 'useGeneration': {
      // Restores a stored visual together with the brief it was made from.
      const base = s.brief === null || briefKey(s.brief) === briefKey(a.brief) ? s : pushBrief(s, a.brief, null);
      const brief = base.brief ?? a.brief;
      return {
        ...base, brief, firstPrompt: s.brief === null ? a.firstPrompt : s.firstPrompt,
        visual: { status: 'idle', error: null, current: a.generation, briefKey: briefKey(a.brief), gallery: s.visual.gallery.filter((g) => g.id !== a.generation.id) },
      };
    }
    case 'refreshUrl': {
      const patch = (g: Generation): Generation => (g.id === a.id ? { ...g, imageUrl: a.imageUrl, imageUrlExpiresAt: a.imageUrlExpiresAt } : g);
      return { ...s, visual: { ...s.visual, current: s.visual.current ? patch(s.visual.current) : null, gallery: s.visual.gallery.map(patch) } };
    }
    case 'markSaved':
      return { ...s, saved: { designId: a.designId, specKey: a.specKey } };
    case 'reset':
      return initialDesignerState();
  }
}

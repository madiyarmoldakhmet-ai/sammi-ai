import { create } from 'zustand';
import { initialState, reduce, type EditorAction, type EditorState } from './editorState';

interface EditorStore {
  state: EditorState;
  dispatch: (action: EditorAction) => void;
}

/** All editor changes go through the pure reducer, so history, validation and tests stay in one place. */
export const useEditorStore = create<EditorStore>((set) => ({
  state: initialState(),
  dispatch: (action) => set((s) => {
    const next = reduce(s.state, action);
    return next === s.state ? s : { state: next };
  }),
}));

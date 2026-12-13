import { newElementId } from '@/features/editor/model/editorState';
import { useEditorStore } from '@/features/editor/model/editorStore';
import { planApply } from './applyLibraryItem';
import type { LibraryItem } from './libraryItems';

/** Applies a library item to the design currently open in the editor. Returns a message for the UI. */
export function applyLibraryItemToEditor(item: LibraryItem): { ok: boolean; message: string } {
  const { state, dispatch } = useEditorStore.getState();
  const plan = planApply(state.spec, state.view, item, newElementId(), state.spec.views[state.view].elements.length);
  if (!plan) return { ok: false, message: `${item.name} cannot be used on the ${state.view} view of this garment.` };
  for (const action of plan.actions) dispatch(action);
  if (plan.selectId) dispatch({ type: 'select', id: plan.selectId });
  return { ok: true, message: plan.message };
}

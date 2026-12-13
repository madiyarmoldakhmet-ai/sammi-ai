import { describe, expect, it } from 'vitest';
import { initialState, reduce, type EditorState } from '../model/editorState';
import { DesignSpecSchema } from '@/shared/schemas/designSpec';
import { changesToActions } from './applySuggestion';
import type { SuggestionChange } from './aiTypes';

let n = 0;
const makeId = () => `ai-${++n}`;
const base = (): EditorState => reduce(initialState('tee'), { type: 'addElement', view: 'front', element: { id: 'p1', kind: 'pocket', variant: 'patch', x: 0.3, y: 0.3, width: 0.1, height: 0.1, rotation: 0, zIndex: 0, locked: false, visible: true } });

describe('changesToActions', () => {
  it('turns valid changes into actions that keep the spec valid, as one undo step', () => {
    const s = base();
    const changes: SuggestionChange[] = [
      { op: 'setBase', color: '#111111', materialId: 'denim' },
      { op: 'add', view: 'front', kind: 'collar', variant: 'shirt' },
      { op: 'update', id: 'p1', color: '#FF0000', x: 0.5 },
    ];
    const { actions, skipped } = changesToActions(s.spec, changes, makeId);
    expect(skipped).toEqual([]);
    const after = reduce(s, { type: 'batch', actions });
    expect(DesignSpecSchema.safeParse(after.spec).success).toBe(true);
    expect(after.spec.base).toEqual({ color: '#111111', materialId: 'denim' });
    expect(after.spec.views.front.elements.some((e) => e.kind === 'collar')).toBe(true);
    expect(after.spec.views.front.elements.find((e) => e.id === 'p1')?.color).toBe('#FF0000');
    expect(reduce(after, { type: 'undo' }).spec).toBe(s.spec);
  });
  it('skips and reports anything it cannot trust', () => {
    const s = base();
    const changes: SuggestionChange[] = [
      { op: 'add', view: 'front', kind: 'jetpack', variant: 'x' },
      { op: 'add', view: 'side', kind: 'pocket', variant: 'patch' },
      { op: 'update', id: 'ghost', x: 0.1 },
      { op: 'remove', id: 'ghost' },
      { op: 'setBase', materialId: 'unobtainium' },
    ];
    const { actions, skipped } = changesToActions(initialState('dress').spec, changes, makeId);
    expect(actions.length).toBe(0);
    expect(skipped.length).toBe(5);
    expect(changesToActions(s.spec, [{ op: 'add', view: 'front', kind: 'jetpack', variant: 'x' }], makeId).actions.length).toBe(0);
  });
  it('never lets a change touch ids the model invented, but removes real ones', () => {
    const s = base();
    expect(changesToActions(s.spec, [{ op: 'remove', id: 'p1' }], makeId).actions).toEqual([{ type: 'removeElement', id: 'p1' }]);
  });
  it('update never changes the element id', () => {
    const s = base();
    const { actions } = changesToActions(s.spec, [{ op: 'update', id: 'p1', rotation: 20 }], makeId);
    expect(actions[0]).toEqual({ type: 'updateElement', id: 'p1', patch: { rotation: 20 } });
  });
});

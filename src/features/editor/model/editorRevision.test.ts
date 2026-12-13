import { describe, expect, it } from 'vitest';
import { createEmptyDesignSpec, type DesignElement } from '@/shared/schemas/designSpec';
import { initialState, isDirty, reduce, type EditorAction, type EditorState } from './editorState';

const run = (s: EditorState, ...actions: EditorAction[]) => actions.reduce(reduce, s);
const el: DesignElement = { id: 'a', kind: 'pocket', variant: 'patch', x: 0.3, y: 0.4, width: 0.12, height: 0.1, rotation: 0, zIndex: 0, locked: false, visible: true };
const spec = createEmptyDesignSpec('tee', '#E8E6E1');

describe('editor state: revision and saving (Stage 8)', () => {
  it('a new design has no revision; loading takes the one from the server', () => {
    expect(initialState('tee').revision).toBe(null);
    expect(run(initialState('tee'), { type: 'loadDesign', id: 'd1', title: 'T', spec, revision: 6 }).revision).toBe(6);
    expect(run(initialState('tee'), { type: 'loadDesign', id: 'd1', title: 'T', spec }).revision).toBe(null);
  });
  it('markSaved stores the new revision; without one the old revision is kept', () => {
    let s = run(initialState('tee'), { type: 'loadDesign', id: 'd1', title: 'T', spec, revision: 2 });
    s = run(s, { type: 'markSaved', id: 'd1', title: 'T', spec: s.spec, revision: 3 });
    expect(s.revision).toBe(3);
    s = run(s, { type: 'markSaved', id: 'd1', title: 'T', spec: s.spec });
    expect(s.revision).toBe(3);
  });
  it('edits made while a save was running stay dirty (the saved spec is the one that was written)', () => {
    let s = run(initialState('tee'), { type: 'addElement', view: 'front', element: el });
    const written = s.spec;
    s = run(s, { type: 'addElement', view: 'front', element: { ...el, id: 'b' } }); // edit while the save is in flight
    s = run(s, { type: 'markSaved', id: 'd1', title: 'Untitled design', spec: written, revision: 1 });
    expect(isDirty(s)).toBe(true);
    expect(s.designId).toBe('d1');
  });
  it('a name typed while saving is kept (keepTitle) and keeps the design dirty; without keepTitle the saved name wins', () => {
    let s = run(initialState('tee'), { type: 'setTitle', title: 'Mine' });
    s = run(s, { type: 'setTitle', title: 'Mine v2' }); // typed during the save of "Mine"
    s = run(s, { type: 'markSaved', id: 'd1', title: 'Mine', spec: s.spec, revision: 1, keepTitle: true });
    expect(s.title).toBe('Mine v2');
    expect(s.savedTitle).toBe('Mine');
    expect(isDirty(s)).toBe(true);
    const typed = run(initialState('tee'), { type: 'setTitle', title: 'Mine v2' });
    const plain = run(typed, { type: 'markSaved', id: 'd1', title: 'Mine', spec: typed.spec, revision: 1 });
    expect(plain.title).toBe('Mine');
    expect(isDirty(plain)).toBe(false);
  });
  it('a copy switches the editor to the copy name and is clean', () => {
    let s = run(initialState('tee'), { type: 'loadDesign', id: 'orig', title: 'Mine', spec, revision: 4 });
    s = run(s, { type: 'markSaved', id: 'copy', title: 'Copy of Mine', spec: s.spec, revision: 1 });
    expect(s.designId).toBe('copy');
    expect(s.title).toBe('Copy of Mine');
    expect(isDirty(s)).toBe(false);
  });
  it('a first save with the same name leaves the design clean', () => {
    let s = run(initialState('tee'), { type: 'addElement', view: 'front', element: el });
    s = run(s, { type: 'markSaved', id: 'd1', title: 'Untitled design', spec: s.spec, revision: 1 });
    expect(isDirty(s)).toBe(false);
    expect(s.revision).toBe(1);
  });
});

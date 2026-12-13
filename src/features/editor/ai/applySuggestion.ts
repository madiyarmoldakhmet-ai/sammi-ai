import type { DesignSpec } from '@/shared/schemas/designSpec';
import { findEntry } from '../model/catalog';
import { HEX_COLOR } from '../model/color';
import { createElementFromCatalog, findElementView, type SpecAction } from '../model/editorState';
import { isMaterialId } from '../model/materials';
import { availableViews } from '../model/templates';
import type { SuggestionChange } from './aiTypes';

export interface AppliedChanges {
  actions: SpecAction[];
  /** Human-readable reasons for every change that was not applied. */
  skipped: string[];
}

/**
 * Turns AI-proposed changes into editor actions. Nothing the model says is trusted: parts must exist in the
 * catalog, ids must exist in the design, views must exist on the template. Anything else is skipped and reported.
 * The result is applied as ONE undoable step, and only when the user clicks Apply.
 */
export function changesToActions(spec: DesignSpec, changes: readonly SuggestionChange[], makeId: () => string): AppliedChanges {
  const actions: SpecAction[] = [];
  const skipped: string[] = [];
  const views = availableViews(spec.templateId);
  let added = 0;

  for (const c of changes) {
    switch (c.op) {
      case 'setBase': {
        const color = c.color && HEX_COLOR.test(c.color) ? c.color : undefined;
        const materialId = isMaterialId(c.materialId) ? c.materialId : undefined;
        if (c.materialId !== undefined && materialId === undefined) skipped.push(`Unknown fabric "${c.materialId}"`);
        if (color !== undefined || materialId !== undefined) actions.push({ type: 'setBase', ...(color ? { color } : {}), ...(materialId ? { materialId } : {}) });
        break;
      }
      case 'add': {
        if (!findEntry(c.kind, c.variant)) { skipped.push(`Unknown part "${c.kind}/${c.variant}"`); break; }
        if (!views.includes(c.view)) { skipped.push(`This garment has no ${c.view} view`); break; }
        const base = createElementFromCatalog(spec, c.view, c.kind, c.variant, makeId(), added++);
        if (!base) { skipped.push(`Could not place "${c.kind}/${c.variant}"`); break; }
        actions.push({
          type: 'addElement', view: c.view,
          element: {
            ...base,
            ...(c.width !== undefined ? { width: c.width } : {}), ...(c.height !== undefined ? { height: c.height } : {}),
            ...(c.x !== undefined ? { x: c.x } : {}), ...(c.y !== undefined ? { y: c.y } : {}),
            ...(c.color ? { color: c.color } : {}), ...(c.text !== undefined ? { text: c.text } : {}),
          },
        });
        break;
      }
      case 'update': {
        if (!findElementView(spec, c.id)) { skipped.push('A change referred to a part that does not exist'); break; }
        const { op: _op, id, ...patch } = c;
        actions.push({ type: 'updateElement', id, patch });
        break;
      }
      case 'remove': {
        if (!findElementView(spec, c.id)) { skipped.push('A removal referred to a part that does not exist'); break; }
        actions.push({ type: 'removeElement', id: c.id });
        break;
      }
    }
  }
  return { actions, skipped };
}

/** One-line description of a change for the UI. */
export function describeChange(c: SuggestionChange): string {
  switch (c.op) {
    case 'setBase': return [c.color ? `Garment color ${c.color}` : '', c.materialId ? `Fabric: ${c.materialId}` : ''].filter(Boolean).join(', ');
    case 'add': return `Add ${findEntry(c.kind, c.variant)?.label ?? `${c.kind}/${c.variant}`} (${c.view})`;
    case 'update': return 'Adjust an existing part';
    case 'remove': return 'Remove a part';
  }
}

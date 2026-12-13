import { createEmptyDesignSpec, type DesignElement, type DesignSpec, type ViewId } from '@/shared/schemas/designSpec';
import { findEntry } from './catalog';
import { CANVAS_H, CANVAS_W } from './scene';
import { DEFAULT_TEMPLATE_ID, availableViews, getTemplate } from './templates';

export const HISTORY_LIMIT = 100;
export const MIN_SIZE = 0.02;

export interface EditorState {
  spec: DesignSpec;
  view: ViewId;
  selectedId: string | null;
  past: DesignSpec[];
  future: DesignSpec[];
  /** Used to merge rapid edits (slider drags) into one undo step. */
  lastKey: string | null;
  /** The saved database row, if any. */
  designId: string | null;
  title: string;
  /** The spec as last saved; the design is "dirty" when spec !== savedSpec. */
  savedSpec: DesignSpec | null;
  /** The name as last saved. */
  savedTitle: string;
  /** Server revision of the saved row (Stage 8); null for a design that has no row yet. Sent back on save to detect conflicts. */
  revision: number | null;
}

export type SpecAction =
  | { type: 'setTemplate'; templateId: string }
  | { type: 'setBase'; color?: string; materialId?: string }
  | { type: 'addElement'; view: ViewId; element: DesignElement }
  | { type: 'updateElement'; id: string; patch: Partial<Omit<DesignElement, 'id'>>; key?: string }
  | { type: 'removeElement'; id: string }
  | { type: 'duplicateElement'; id: string; newId: string }
  | { type: 'reorder'; id: string; direction: 'front' | 'back' | 'forward' | 'backward' };

export type EditorAction =
  | SpecAction
  | { type: 'batch'; actions: SpecAction[] }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'select'; id: string | null }
  | { type: 'setView'; view: ViewId }
  | { type: 'setTitle'; title: string }
  | { type: 'newDesign'; templateId: string }
  | { type: 'loadDesign'; id: string; title: string; spec: DesignSpec; revision?: number }
  | {
      type: 'markSaved'; id: string; title: string; spec: DesignSpec; revision?: number;
      /** Keep the name now in the field (the person typed more while the save ran); it stays an unsaved change. */
      keepTitle?: boolean;
    };

export function initialState(templateId: string = DEFAULT_TEMPLATE_ID): EditorState {
  return {
    spec: createEmptyDesignSpec(templateId, '#E8E6E1'),
    view: 'front', selectedId: null, past: [], future: [], lastKey: null, designId: null, title: 'Untitled design', savedSpec: null, savedTitle: '', revision: null,
  };
}

/** Unsaved changes: any edit on a new design, or a spec that differs from the saved one. */
export const isDirty = (s: EditorState): boolean =>
  s.savedSpec === null ? s.past.length > 0 : s.spec !== s.savedSpec || s.title.trim() !== s.savedTitle;

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Keeps an element valid for the DesignSpec schema and on the canvas. */
export function clampElement(el: DesignElement): DesignElement {
  const width = clamp(el.width, MIN_SIZE, 1);
  const height = clamp(el.height, MIN_SIZE, 1);
  let rotation = ((el.rotation + 180) % 360 + 360) % 360 - 180;
  if (rotation === -180) rotation = 180;
  return { ...el, width, height, x: clamp(el.x, 0, 1), y: clamp(el.y, 0, 1), rotation };
}

const allElements = (spec: DesignSpec): DesignElement[] => [...spec.views.front.elements, ...spec.views.back.elements, ...spec.views.side.elements];

export function findElementView(spec: DesignSpec, id: string): ViewId | null {
  for (const v of ['front', 'back', 'side'] as const) if (spec.views[v].elements.some((e) => e.id === id)) return v;
  return null;
}

const mapView = (spec: DesignSpec, view: ViewId, fn: (els: DesignElement[]) => DesignElement[]): DesignSpec => ({
  ...spec, views: { ...spec.views, [view]: { elements: fn(spec.views[view].elements) } },
});

/** Pure spec transition. Returns the SAME object when nothing changed. */
export function applySpecAction(spec: DesignSpec, a: SpecAction): DesignSpec {
  switch (a.type) {
    case 'setTemplate': {
      if (!getTemplate(a.templateId) || a.templateId === spec.templateId) return spec;
      // Garment shapes differ, so placed parts would no longer line up: start the new garment clean, keep fabric and color.
      return { ...createEmptyDesignSpec(a.templateId, spec.base.color), base: spec.base };
    }
    case 'setBase': {
      const base = { ...spec.base, ...(a.color !== undefined ? { color: a.color } : {}), ...(a.materialId !== undefined ? { materialId: a.materialId } : {}) };
      return base.color === spec.base.color && base.materialId === spec.base.materialId ? spec : { ...spec, base };
    }
    case 'addElement': {
      if (!availableViews(spec.templateId).includes(a.view) || allElements(spec).some((e) => e.id === a.element.id)) return spec;
      const top = Math.max(-1, ...spec.views[a.view].elements.map((e) => e.zIndex));
      return mapView(spec, a.view, (els) => [...els, clampElement({ ...a.element, zIndex: top + 1 })]);
    }
    case 'updateElement': {
      const view = findElementView(spec, a.id);
      if (!view) return spec;
      let changed = false;
      const next = mapView(spec, view, (els) => els.map((e) => {
        if (e.id !== a.id) return e;
        const updated = clampElement({ ...e, ...a.patch, id: e.id });
        if (JSON.stringify(updated) !== JSON.stringify(e)) changed = true;
        return updated;
      }));
      return changed ? next : spec;
    }
    case 'removeElement': {
      const view = findElementView(spec, a.id);
      return view ? mapView(spec, view, (els) => els.filter((e) => e.id !== a.id)) : spec;
    }
    case 'duplicateElement': {
      const view = findElementView(spec, a.id);
      const src = view ? spec.views[view].elements.find((e) => e.id === a.id) : undefined;
      if (!view || !src || allElements(spec).some((e) => e.id === a.newId)) return spec;
      const top = Math.max(-1, ...spec.views[view].elements.map((e) => e.zIndex));
      const copy = clampElement({ ...src, id: a.newId, x: Math.min(src.x + 0.03, 1 - src.width), y: Math.min(src.y + 0.03, 1 - src.height), zIndex: top + 1, locked: false });
      return mapView(spec, view, (els) => [...els, copy]);
    }
    case 'reorder': {
      const view = findElementView(spec, a.id);
      if (!view) return spec;
      const ordered = spec.views[view].elements.map((e, i) => ({ e, i })).sort((x, y) => x.e.zIndex - y.e.zIndex || x.i - y.i).map((x) => x.e);
      const idx = ordered.findIndex((e) => e.id === a.id);
      const target = a.direction === 'front' ? ordered.length - 1 : a.direction === 'back' ? 0 : clamp(idx + (a.direction === 'forward' ? 1 : -1), 0, ordered.length - 1);
      if (target === idx) return spec;
      const [moved] = ordered.splice(idx, 1);
      ordered.splice(target, 0, moved!);
      const z = new Map(ordered.map((e, i) => [e.id, i]));
      return mapView(spec, view, (els) => els.map((e) => ({ ...e, zIndex: z.get(e.id) ?? e.zIndex })));
    }
  }
}

function commit(state: EditorState, spec: DesignSpec, key: string | null): EditorState {
  if (spec === state.spec) return state;
  const merge = key !== null && key === state.lastKey;
  const past = merge ? state.past : [...state.past, state.spec].slice(-HISTORY_LIMIT);
  return { ...state, spec, past, future: [], lastKey: key };
}

/** Keeps selection and the active view valid after the spec changed. */
function reconcile(state: EditorState): EditorState {
  const views = availableViews(state.spec.templateId);
  const view = views.includes(state.view) ? state.view : (views[0] ?? 'front');
  const selectedId = state.selectedId && findElementView(state.spec, state.selectedId) ? state.selectedId : null;
  return view === state.view && selectedId === state.selectedId ? state : { ...state, view, selectedId };
}

export function reduce(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'undo': {
      const prev = state.past[state.past.length - 1];
      if (!prev) return state;
      return reconcile({ ...state, spec: prev, past: state.past.slice(0, -1), future: [state.spec, ...state.future], lastKey: null });
    }
    case 'redo': {
      const next = state.future[0];
      if (!next) return state;
      return reconcile({ ...state, spec: next, past: [...state.past, state.spec], future: state.future.slice(1), lastKey: null });
    }
    case 'select':
      return state.selectedId === action.id ? state : { ...state, selectedId: action.id && findElementView(state.spec, action.id) ? action.id : null };
    case 'setView':
      return availableViews(state.spec.templateId).includes(action.view) && action.view !== state.view ? { ...state, view: action.view, selectedId: null } : state;
    case 'setTitle':
      return { ...state, title: action.title };
    case 'newDesign':
      return { ...initialState(getTemplate(action.templateId) ? action.templateId : DEFAULT_TEMPLATE_ID) };
    case 'loadDesign':
      return reconcile({ ...initialState(action.spec.templateId), spec: action.spec, designId: action.id, title: action.title, savedSpec: action.spec, savedTitle: action.title.trim(), revision: action.revision ?? null });
    case 'markSaved':
      // A name typed while the save was running stays in the field (and keeps the design dirty) instead of being overwritten.
      return { ...state, designId: action.id, title: action.keepTitle ? state.title : action.title, savedSpec: action.spec, savedTitle: action.title.trim(), revision: action.revision ?? state.revision };
    case 'batch': {
      const spec = action.actions.reduce(applySpecAction, state.spec);
      return reconcile(commit(state, spec, null));
    }
    default: {
      const key = action.type === 'updateElement' && action.key ? action.key : null;
      return reconcile(commit(state, applySpecAction(state.spec, action), key));
    }
  }
}

// ---------- helpers used by the UI ----------
export function newElementId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  return c?.randomUUID ? c.randomUUID() : `el-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Creates a new element from a catalog entry, placed at the template's anchor for that part. */
export function createElementFromCatalog(spec: DesignSpec, view: ViewId, kind: string, variant: string, id: string, stackIndex = 0): DesignElement | null {
  const entry = findEntry(kind, variant);
  const gv = getTemplate(spec.templateId)?.views[view];
  if (!entry || !gv) return null;
  const anchor = gv.anchors[entry.anchor] ?? gv.anchors.center ?? { x: CANVAS_W / 2, y: CANVAS_H / 2 };
  const jitter = (stackIndex % 5) * 18;
  const width = entry.size.w / CANVAS_W;
  const height = entry.size.h / CANVAS_H;
  return clampElement({
    id, kind: entry.kind, variant: entry.variant, x: (anchor.x + jitter) / CANVAS_W - width / 2,
    y: (anchor.y + jitter) / CANVAS_H - (entry.anchorTop ? 0 : height / 2),
    width, height, rotation: anchor.rotation ?? 0, zIndex: 0, color: entry.color, locked: false, visible: true,
    ...(entry.text ? { text: entry.text } : {}),
  });
}


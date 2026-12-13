import type { DesignElement, DesignSpec, ViewId } from '@/shared/schemas/designSpec';
import { clampElement } from '@/features/editor/model/editorState';
import { IMAGE_KIND, IMAGE_VARIANT } from '@/features/editor/model/images';
import { CANVAS_H, CANVAS_W } from '@/features/editor/model/scene';
import { availableViews, getTemplate } from '@/features/editor/model/templates';
import type { ApplyPlan } from '@/features/library/applyLibraryItem';
import { isUuid } from './assetId';

/** Long side of a freshly placed image, in canvas pixels (the canvas is 800 x 1000). */
export const IMAGE_DEFAULT_LONG_SIDE = 240;

/** The part of an asset placement needs. */
export interface PlaceableImage {
  id: string;
  name: string;
  width: number;
  height: number;
}

/**
 * Builds the element for "put this uploaded image on the garment": the same kind of element the editor already has
 * (position and size in 0..1, undo, save), at the garment's center, sized to the picture's own proportions.
 */
export function createImageElement(spec: DesignSpec, view: ViewId, asset: PlaceableImage, id: string, stackIndex = 0): DesignElement | null {
  const gv = getTemplate(spec.templateId)?.views[view];
  if (!gv || !isUuid(asset.id) || !(asset.width > 0 && asset.height > 0)) return null;
  const k = IMAGE_DEFAULT_LONG_SIDE / Math.max(asset.width, asset.height);
  const w = asset.width * k, h = asset.height * k;
  const anchor = gv.anchors.center ?? { x: CANVAS_W / 2, y: CANVAS_H / 2 };
  const jitter = (stackIndex % 5) * 18;
  const width = w / CANVAS_W, height = h / CANVAS_H;
  return clampElement({
    id, kind: IMAGE_KIND, variant: IMAGE_VARIANT, assetId: asset.id.toLowerCase(),
    x: (anchor.x + jitter) / CANVAS_W - width / 2, y: (anchor.y + jitter) / CANVAS_H - height / 2,
    width, height, rotation: anchor.rotation ?? 0, zIndex: 0, locked: false, visible: true,
  } as DesignElement);
}

/** Same shape as the library's apply plan, so the editor, the library and the AI Designer all use one placement path. */
export function planPlaceImage(spec: DesignSpec, view: ViewId, asset: PlaceableImage, newId: string, stackIndex = 0): ApplyPlan | null {
  if (!availableViews(spec.templateId).includes(view)) return null;
  const element = createImageElement(spec, view, asset, newId, stackIndex);
  if (!element) return null;
  return { actions: [{ type: 'addElement', view, element }], selectId: newId, message: `Added ${asset.name} to the ${view} view.` };
}

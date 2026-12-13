import type { DesignSpec, ViewId } from '@/shared/schemas/designSpec';
import { createElementFromCatalog, type SpecAction } from '@/features/editor/model/editorState';
import { availableViews } from '@/features/editor/model/templates';
import { parseAssetId } from '@/features/assets/assetId';
import type { UserAsset } from '@/features/assets/assets';
import { planPlaceImage } from '@/features/assets/placeImage';
import { findLibraryItem, userAssetItem, type LibraryItem } from './libraryItems';

export interface ApplyPlan {
  /** Editor actions to dispatch (each one is a normal, undoable editor step). */
  actions: SpecAction[];
  /** The new part to select afterwards, if any. */
  selectId: string | null;
  /** Human-readable result for the UI. */
  message: string;
}

/**
 * Turns "use this library item" into ordinary editor actions. It reuses createElementFromCatalog (placement at the
 * garment's anchors) and the reducer's setBase, so there is no second implementation of how parts are added.
 * Returns null when the item cannot be used here (for example, a view the garment does not have).
 */
export function planApply(spec: DesignSpec, view: ViewId, item: LibraryItem, newId: string, stackIndex = 0): ApplyPlan | null {
  if (item.type === 'fabric') {
    if (spec.base.materialId === item.materialId) return { actions: [], selectId: null, message: `${item.name} is already the garment fabric.` };
    return { actions: [{ type: 'setBase', materialId: item.materialId }], selectId: null, message: `Garment fabric set to ${item.name}.` };
  }
  if (item.type === 'image') {
    // An uploaded picture: same placement path as every other part (see assets/placeImage.ts).
    return planPlaceImage(spec, view, { id: item.asset.id, name: item.name, width: item.asset.width, height: item.asset.height }, newId, stackIndex);
  }
  if (!availableViews(spec.templateId).includes(view)) return null;
  const element = createElementFromCatalog(spec, view, item.kind, item.variant, newId, stackIndex);
  if (!element) return null;
  return { actions: [{ type: 'addElement', view, element }], selectId: newId, message: `Added ${item.name} to the ${view} view.` };
}

/** Same as planApply for an id that came from a link (/studio?add=...). Unknown or malformed ids return null. */
export function planApplyFromId(spec: DesignSpec, view: ViewId, rawId: string | null, newId: string): ApplyPlan | null {
  const item = findLibraryItem(rawId);
  return item ? planApply(spec, view, item, newId) : null;
}

/**
 * Same as planApplyFromId, but understands every kind of id a link can carry: built-in ids (`part:...`, `fabric:...`)
 * and uploaded images (`asset:<uuid>`, `ASSET-<uuid>` or a bare uuid). Images are looked up through `loadUserAsset`,
 * which returns null when the image does not exist or does not belong to the signed-in user.
 */
export async function planApplyFromLink(
  spec: DesignSpec, view: ViewId, rawId: string | null, newId: string, loadUserAsset: (id: string) => Promise<UserAsset | null>,
): Promise<ApplyPlan | null> {
  const ref = parseAssetId(rawId);
  if (!ref) return null;
  if (ref.source === 'builtin') return planApplyFromId(spec, view, rawId, newId);
  const asset = await loadUserAsset(ref.assetId);
  return asset ? planApply(spec, view, userAssetItem(asset), newId) : null;
}

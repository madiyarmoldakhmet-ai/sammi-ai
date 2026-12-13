import type { DesignSpec, ViewId } from '@/shared/schemas/designSpec';
import { planApply, type ApplyPlan } from '@/features/library/applyLibraryItem';
import { normalizeUserAssetId } from '@/features/assets/assetId';
import { LIBRARY_ITEMS, findLibraryItem } from '@/features/library/libraryItems';

/**
 * Asset integration for the AI Designer (Stage 7).
 *
 * The AI Designer does not own a resource library. It asks this registry "which assets exist?" (to tell the AI what it may
 * use) and "put this asset into the design" (to turn the AI's choice into ordinary editor actions). Today one provider is
 * registered: the built-in Stage 6.1 library, a thin wrapper over `libraryItems.ts` / `applyLibraryItem.ts` (unchanged).
 *
 * STAGE 6.2 (user uploads): `features/assets/userAssetProvider.ts` registers a second provider, `user-uploads`, with the user's
 * real uploaded images (id = the asset uuid). It is registered while the AI Designer screen is open (`useUserAssetProvider`);
 * without it (signed out, or in tests) only the built-in library exists. `assetId` already exists in DesignSpec v1, so no schema change was needed.
 */

export type DesignerAssetSource = 'builtin' | 'user';
export type DesignerAssetType = 'part' | 'fabric' | 'image';

/** What the AI is told about an asset. Deliberately small: id, name, type, where it comes from. */
export interface DesignerAsset {
  /** Built-in: the library id ("part:pocket/patch", "fabric:denim"). User assets: the asset uuid. Unique across providers. */
  id: string;
  name: string;
  type: DesignerAssetType;
  source: DesignerAssetSource;
}

export interface AssetProvider {
  readonly id: string;
  readonly source: DesignerAssetSource;
  /** Current assets of this provider (a snapshot; providers load their data themselves). */
  list(): readonly DesignerAsset[];
  /** Turns "use this asset" into ordinary editor actions (all undoable, saved in the DesignSpec). Null when it cannot be placed. */
  plan(spec: DesignSpec, view: ViewId, asset: DesignerAsset, newId: string, stackIndex: number): ApplyPlan | null;
}

/** Stage 6.1 library as a provider. Same items, same placement code as the editor's Library tab. */
export const builtinAssetProvider: AssetProvider = {
  id: 'builtin',
  source: 'builtin',
  list: () => LIBRARY_ITEMS.map((i) => ({ id: i.id, name: i.name, type: i.type, source: 'builtin' as const })),
  plan(spec, view, asset, newId, stackIndex) {
    const item = findLibraryItem(asset.id);
    return item ? planApply(spec, view, item, newId, stackIndex) : null;
  },
};

const providers: AssetProvider[] = [builtinAssetProvider];

export function registerAssetProvider(provider: AssetProvider): void {
  if (provider.id === 'builtin') throw new Error('The built-in provider cannot be replaced.');
  const i = providers.findIndex((p) => p.id === provider.id);
  if (i >= 0) providers[i] = provider;
  else providers.push(provider);
}

export function unregisterAssetProvider(id: string): void {
  const i = providers.findIndex((p) => p.id === id && p.id !== 'builtin');
  if (i >= 0) providers.splice(i, 1);
}

export const listAssets = (): DesignerAsset[] => providers.flatMap((p) => [...p.list()]);

function resolveExact(id: string): { asset: DesignerAsset; provider: AssetProvider } | null {
  for (const provider of providers) {
    const asset = provider.list().find((a) => a.id === id);
    if (asset) return { asset, provider };
  }
  return null;
}

/** Finds an asset by id. Uploaded images are also found by `asset:<uuid>`, `ASSET-<uuid>` or an upper-case uuid (same image). */
export function resolveAsset(id: string): { asset: DesignerAsset; provider: AssetProvider } | null {
  const exact = resolveExact(id);
  if (exact) return exact;
  const uuid = normalizeUserAssetId(id);
  return uuid && uuid !== id ? resolveExact(uuid) : null;
}

/** True when at least one non-built-in provider (Stage 6.2 user assets) is registered. */
export const hasUserAssets = (): boolean => providers.some((p) => p.source === 'user');

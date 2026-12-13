import type { AssetProvider } from '@/features/ai-designer/assets/assetRegistry';
import { planPlaceImage } from './placeImage';
import { normalizeUserAssetId } from './assetId';
import type { UserAsset } from './assets';

export const USER_PROVIDER_ID = 'user-uploads';

/** The images the registry currently offers. Replaced whenever the signed-in user's list is (re)loaded. */
let snapshot: readonly UserAsset[] = [];
export const setUserAssetSnapshot = (assets: readonly UserAsset[]): void => { snapshot = assets; };
export const getUserAssetSnapshot = (): readonly UserAsset[] => snapshot;

/**
 * The Stage 6.2 provider for the AI Designer's asset registry. It offers the user's real uploaded images (id = the asset
 * uuid, as the registry contract says) and places one through the same code the editor's Library tab uses.
 */
export const userAssetProvider: AssetProvider = {
  id: USER_PROVIDER_ID,
  source: 'user',
  list: () => snapshot.map((a) => ({ id: a.id, name: a.name, type: 'image' as const, source: 'user' as const })),
  plan(spec, view, asset, newId, stackIndex) {
    const id = normalizeUserAssetId(asset.id);
    const found = id ? snapshot.find((a) => a.id === id) : undefined;
    return found ? planPlaceImage(spec, view, { id: found.id, name: found.name, width: found.width, height: found.height }, newId, stackIndex) : null;
  },
};

import { useEffect } from 'react';
import { registerAssetProvider, unregisterAssetProvider } from '@/features/ai-designer/assets/assetRegistry';
import { USER_PROVIDER_ID, setUserAssetSnapshot, userAssetProvider } from './userAssetProvider';
import { useUserAssets } from './useUserAssets';

/**
 * Call once on a screen that talks to the AI Designer: registers the provider while the screen is open and keeps its list
 * in step with the user's uploads. When the screen closes (or the user signs out) the provider and the list are removed again.
 */
export function useUserAssetProvider(): void {
  const { data } = useUserAssets();
  useEffect(() => {
    registerAssetProvider(userAssetProvider);
    return () => {
      unregisterAssetProvider(USER_PROVIDER_ID);
      setUserAssetSnapshot([]);
    };
  }, []);
  useEffect(() => { setUserAssetSnapshot(data?.assets ?? []); }, [data]);
}

import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { isImageElement, type ImageInfo, type ImageLookup } from '@/features/editor/model/images';
import { isSupabaseConfigured } from '@/shared/lib/supabase';
import type { DesignSpec, ViewId } from '@/shared/schemas/designSpec';
import { listUserAssets, loadAssetDataUrl } from './assetApi';
import { normalizeUserAssetId } from './assetId';
import type { UserAsset } from './assets';

export const USER_ASSETS_KEY = 'user-assets';
export const ASSET_IMAGE_KEY = 'asset-image';

/** The signed-in user's images. Disabled (no request) when signed out or when Supabase is not configured. */
export function useUserAssets(options: { enabled?: boolean } = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [USER_ASSETS_KEY, user?.id ?? 'anonymous'],
    queryFn: listUserAssets,
    enabled: Boolean(user) && isSupabaseConfigured && (options.enabled ?? true),
    staleTime: 60_000,
    retry: 1,
  });
}

/** Ids (lowercase uuids) of the images a design uses, for one view or for all views. */
export function imageIdsOf(spec: DesignSpec, view?: ViewId): string[] {
  const views = view ? [spec.views[view]] : [spec.views.front, spec.views.back, spec.views.side];
  const ids = new Set<string>();
  for (const v of views) {
    for (const el of v.elements) {
      const id = isImageElement(el) ? normalizeUserAssetId(el.assetId) : null;
      if (id) ids.add(id);
    }
  }
  return [...ids].sort();
}

export interface AssetImages {
  /** Pass to buildScene(). Always returns the newest known state of each image. */
  lookup: ImageLookup;
  /** Images of this design that are still being loaded. */
  pending: number;
  /** Images of this design that exist but could not be loaded. */
  failed: number;
  /** Images this design refers to that the user does not have (deleted, or not signed in). */
  missing: number;
}

const NONE: AssetImages = { lookup: () => undefined, pending: 0, failed: 0, missing: 0 };

/**
 * Loads the pictures a design uses so the canvas, the SVG export and the thumbnails can draw them.
 * Designs without images cost nothing: no request is made.
 */
export function useAssetImages(spec: DesignSpec, view?: ViewId): AssetImages {
  const ids = useMemo(() => imageIdsOf(spec, view), [spec, view]);
  // The list is only requested when the design really contains an image.
  const assets = useUserAssets({ enabled: ids.length > 0 });
  const byId = useMemo(() => new Map<string, UserAsset>((assets.data?.assets ?? []).map((a) => [a.id, a])), [assets.data]);

  const results = useQueries({
    queries: ids.map((id) => {
      const asset = byId.get(id);
      return {
        queryKey: [ASSET_IMAGE_KEY, id, asset?.path ?? ''],
        queryFn: () => loadAssetDataUrl(asset!.path),
        enabled: asset !== undefined,
        staleTime: Infinity,
        gcTime: 10 * 60_000,
        retry: 1,
      };
    }),
  });

  // `lookup` changes only when something it reports changes, so thumbnails are not redrawn on every render.
  const listLoading = assets.isLoading || (assets.isFetching && !assets.data);
  const signature = ids.map((id, i) => `${id}:${byId.has(id) ? 1 : 0}:${results[i]?.data ? results[i]?.dataUpdatedAt : results[i]?.isError ? 'e' : 'p'}`).join('|') + (listLoading ? '|L' : '');
  return useMemo<AssetImages>(() => {
    if (ids.length === 0) return NONE;
    const info = new Map<string, ImageInfo>();
    let pending = 0, failed = 0, missing = 0;
    ids.forEach((id, i) => {
      const asset = byId.get(id);
      const q = results[i];
      if (!asset) {
        if (listLoading) { pending++; info.set(id, { w: 1, h: 1 }); } else missing++;
        return;
      }
      if (q?.data) info.set(id, { w: asset.width, h: asset.height, src: q.data });
      else if (q?.isError) { failed++; info.set(id, { w: asset.width, h: asset.height, failed: true }); }
      else { pending++; info.set(id, { w: asset.width, h: asset.height }); }
    });
    return { lookup: (id) => info.get(id), pending, failed, missing };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `signature` summarises ids, byId and results
  }, [signature]);
}

/** The picture of ONE asset (library cards). `undefined` while loading, `null` when it failed. */
export function useAssetPicture(asset: Pick<UserAsset, 'id' | 'path'> | undefined): string | null | undefined {
  const q = useQuery({
    queryKey: [ASSET_IMAGE_KEY, asset?.id ?? '', asset?.path ?? ''],
    queryFn: () => loadAssetDataUrl(asset!.path),
    enabled: asset !== undefined,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: 1,
  });
  if (asset === undefined) return null;
  return q.data ?? (q.isError ? null : undefined);
}

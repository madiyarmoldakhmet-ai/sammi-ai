import { afterEach, describe, expect, it } from 'vitest';
import { buildInterpretRequest } from '@/features/ai-designer/api/designerTypes';
import { InterpretRequestSchema } from '../../../api/_lib/designerSchemas';
import { hasUserAssets, listAssets, registerAssetProvider, resolveAsset, unregisterAssetProvider } from '@/features/ai-designer/assets/assetRegistry';
import { createEmptyDesignSpec, DesignSpecSchema } from '@/shared/schemas/designSpec';
import { applySpecAction } from '@/features/editor/model/editorState';
import { LIBRARY_ITEMS } from '@/features/library/libraryItems';
import type { UserAsset } from './assets';
import { setUserAssetSnapshot, userAssetProvider, USER_PROVIDER_ID } from './userAssetProvider';

const A1 = '3f2b8c1e-9a4d-4e6b-8c7a-1d2e3f4a5b6c', OWNER = '00000000-0000-0000-0000-0000000000a1';
const asset = (id: string, name: string): UserAsset => ({ id, name, mime: 'image/png', bytes: 1, width: 400, height: 200, path: `${OWNER}/${id}.png`, createdAt: 'x' });

afterEach(() => { unregisterAssetProvider(USER_PROVIDER_ID); setUserAssetSnapshot([]); });

describe('the real user-asset provider in the AI Designer registry', () => {
  it('offers the real uploads as image assets with the user source, next to the built-in library', () => {
    setUserAssetSnapshot([asset(A1, 'Summer logo')]);
    registerAssetProvider(userAssetProvider);
    expect(hasUserAssets()).toBe(true);
    expect(listAssets().length).toBe(LIBRARY_ITEMS.length + 1);
    expect(listAssets().find((a) => a.id === A1)).toEqual({ id: A1, name: 'Summer logo', type: 'image', source: 'user' });
  });
  it('its assets reach the AI request, and the request is accepted by the server schema', () => {
    setUserAssetSnapshot([asset(A1, 'Summer logo')]);
    registerAssetProvider(userAssetProvider);
    const body = buildInterpretRequest('shirt with my logo', null);
    expect(body.libraryItems.some((i) => i.id === A1 && i.type === 'image' && i.source === 'user')).toBe(true);
    expect(InterpretRequestSchema.safeParse(body).success).toBe(true);
  });
  it('places a real image element (kind logo / variant image, with the asset id) that is valid for DesignSpec', () => {
    setUserAssetSnapshot([asset(A1, 'Summer logo')]);
    registerAssetProvider(userAssetProvider);
    const found = resolveAsset(A1)!;
    expect(found.provider).toBe(userAssetProvider);
    const spec = createEmptyDesignSpec('tee', '#FFFFFF');
    const plan = found.provider.plan(spec, 'front', found.asset, 'n1', 0)!;
    const built = plan.actions.reduce(applySpecAction, spec);
    const el = built.views.front.elements[0]!;
    expect([el.kind, el.variant, el.assetId]).toEqual(['logo', 'image', A1]);
    expect(DesignSpecSchema.safeParse(built).success).toBe(true);
  });
  it('an id in another notation resolves to the same image; a deleted or foreign id does not resolve', () => {
    setUserAssetSnapshot([asset(A1, 'Summer logo')]);
    registerAssetProvider(userAssetProvider);
    for (const raw of [`asset:${A1}`, `ASSET-${A1.toUpperCase()}`, A1.toUpperCase()]) expect(resolveAsset(raw)?.asset.id).toBe(A1);
    expect(resolveAsset('11111111-1111-4111-8111-111111111111')).toBe(null);
    setUserAssetSnapshot([]);
    expect(resolveAsset(A1)).toBe(null);
  });
  it('cannot place an image that is not (or no longer) in the list', () => {
    setUserAssetSnapshot([]);
    expect(userAssetProvider.plan(createEmptyDesignSpec('tee'), 'front', { id: A1, name: 'x', type: 'image', source: 'user' }, 'n', 0)).toBe(null);
  });
  it('after unregistering, only the built-in library is left', () => {
    setUserAssetSnapshot([asset(A1, 'x')]);
    registerAssetProvider(userAssetProvider);
    unregisterAssetProvider(USER_PROVIDER_ID);
    expect(hasUserAssets()).toBe(false);
    expect(listAssets().length).toBe(LIBRARY_ITEMS.length);
  });
});

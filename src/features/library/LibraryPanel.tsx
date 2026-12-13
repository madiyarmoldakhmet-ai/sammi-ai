import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AssetItemControls, AssetUploader } from '@/features/assets/AssetManager';
import { useUserAssets } from '@/features/assets/useUserAssets';
import { useAuth } from '@/features/auth/AuthProvider';
import { isSupabaseConfigured } from '@/shared/lib/supabase';
import { Notice } from '@/shared/ui/ui';
import { useEditorStore } from '@/features/editor/model/editorStore';
import { applyLibraryItemToEditor } from './applyToEditor';
import { LibraryBrowser } from './LibraryBrowser';
import { LIBRARY_ITEMS, userAssetItem, type LibraryItem } from './libraryItems';

/** The editor's Library tab: choose a component or one of your own images and it is added to the design that is open. */
export function LibraryPanel() {
  const view = useEditorStore((s) => s.state.view);
  const { user } = useAuth();
  const assets = useUserAssets();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const mine = assets.data?.assets;
  const items = useMemo<readonly LibraryItem[]>(() => (mine ? [...LIBRARY_ITEMS, ...mine.map(userAssetItem)] : LIBRARY_ITEMS), [mine]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">Parts and images are added to the {view} view; fabrics apply to the whole garment. Everything can be edited, undone and saved.</p>
      <div aria-live="polite" className="min-h-6">
        {result ? <Notice kind={result.ok ? 'success' : 'error'}>{result.message}</Notice> : null}
      </div>

      {user && isSupabaseConfigured ? (
        <>
          <AssetUploader count={mine?.length ?? 0} />
          {assets.isError ? <Notice kind="error">{assets.error instanceof Error ? assets.error.message : 'Could not load your images.'}</Notice> : null}
          {assets.data && assets.data.unreadable > 0 ? <Notice kind="info">{assets.data.unreadable} of your images could not be read and are hidden.</Notice> : null}
        </>
      ) : (
        <p className="text-sm text-gray-600">
          <Link to="/login" className="underline underline-offset-4">Sign in</Link> to upload your own images and use them on a garment.
        </p>
      )}

      <LibraryBrowser
        compact
        items={items}
        actionFor={(item) => (
          <button type="button" onClick={() => setResult(applyLibraryItemToEditor(item))} aria-label={`${item.type === 'fabric' ? 'Use fabric' : 'Add'} ${item.name}`} className="border border-gray-200 px-3 py-2 text-sm transition-colors hover:bg-gray-50">
            {item.type === 'fabric' ? 'Use fabric' : 'Add'}
          </button>
        )}
        extraFor={(item) => (item.type === 'image' ? <AssetItemControls asset={item.asset} /> : null)}
      />
    </div>
  );
}

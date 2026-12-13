import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useUserAssets } from '@/features/assets/useUserAssets';
import { PageShell } from '@/shared/ui/ui';
import { DEFAULT_TEMPLATE_ID } from '@/features/editor/model/templates';
import { LibraryBrowser } from './LibraryBrowser';
import { LIBRARY_ITEMS, userAssetItem, type LibraryItem } from './libraryItems';

/** Public page: browse every component the editor offers. "Use in the Studio" opens a new design with the component already in it. */
export function LibraryPage() {
  // Signed-in visitors also see their own uploaded images (the list is empty and no request is made for everyone else).
  const mine = useUserAssets().data?.assets;
  const items = useMemo<readonly LibraryItem[]>(() => (mine ? [...LIBRARY_ITEMS, ...mine.map(userAssetItem)] : LIBRARY_ITEMS), [mine]);
  return (
    <PageShell title="Asset Library" intro="Every ready-made component of the editor: fabrics, pockets, fasteners, collars, sleeves, decorations and details. Pick one to start a design with it." wide>
      <LibraryBrowser
        items={items}
        actionFor={(item) => (
          <Link to={`/studio?template=${DEFAULT_TEMPLATE_ID}&add=${encodeURIComponent(item.id)}`} aria-label={`Use ${item.name} in the Studio`} className="border border-gray-200 px-3 py-2 text-center text-sm transition-colors hover:bg-gray-50">
            Use in the Studio
          </Link>
        )}
      />
    </PageShell>
  );
}

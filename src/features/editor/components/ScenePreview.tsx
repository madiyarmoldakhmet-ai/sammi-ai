import { useMemo } from 'react';
import { useAssetImages } from '@/features/assets/useUserAssets';
import type { DesignSpec, ViewId } from '@/shared/schemas/designSpec';
import { buildScene } from '../model/scene';
import { sceneToSvg, svgToDataUrl } from '../model/svg';

/**
 * Static thumbnail of a design view, drawn from the same scene the editor uses (shown as an <img>, so it can never run scripts).
 * Uploaded images are embedded as data URLs, so they appear here too; a design without images makes no request at all.
 */
export function ScenePreview({ spec, view = 'front', alt, className = '' }: { spec: DesignSpec; view?: ViewId; alt: string; className?: string }) {
  const { lookup } = useAssetImages(spec, view);
  const url = useMemo(() => svgToDataUrl(sceneToSvg(buildScene(spec, view, lookup), '#F6F6F7')), [spec, view, lookup]);
  return <img src={url} alt={alt} className={className} loading="lazy" draggable={false} />;
}

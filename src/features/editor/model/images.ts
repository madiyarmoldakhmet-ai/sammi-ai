import { fitContain } from '@/features/assets/assets';
import type { DesignElement } from '@/shared/schemas/designSpec';
import type { SceneNode } from './nodes';

/**
 * Images in the scene (Stage 6.2). An image element in a DesignSpec is an ordinary element:
 *   kind 'logo', variant 'image', assetId = uuid of the user asset.
 * It is NOT a catalog part, so it never shows up in the built-in library or in the parts the AI may add.
 * The scene builder stays pure: it receives what is known about each image through an `ImageLookup`.
 */

export const IMAGE_KIND = 'logo';
export const IMAGE_VARIANT = 'image';

/** What the renderer knows about one asset: its natural size (from the database row) and, once loaded, the picture itself. */
export interface ImageInfo {
  w: number;
  h: number;
  /** A data: URL (see isSafeImageSrc). Absent while the picture is still loading or when it failed to load. */
  src?: string;
  /** True when loading failed (the placeholder then says so instead of waiting forever). */
  failed?: boolean;
}
/** Look up an asset by its lowercase uuid. `undefined` = unknown to this user (deleted, or not signed in). */
export type ImageLookup = (assetId: string) => ImageInfo | undefined;

export const isImageElement = (el: Pick<DesignElement, 'kind' | 'variant'>): boolean => el.kind === IMAGE_KIND && el.variant === IMAGE_VARIANT;

/** The only picture sources a scene may carry: an embedded raster image. Anything else is dropped by every renderer. */
const SAFE_SRC = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const MAX_IMAGE_SRC_LENGTH = 3_000_000;
export const isSafeImageSrc = (src: unknown): src is string => typeof src === 'string' && src.length <= MAX_IMAGE_SRC_LENGTH && SAFE_SRC.test(src);

const GREY = '#9A9AA2';

/** Drawing of an image element: the picture fitted into the element's box, or an honest placeholder (never an empty hole). */
export function imageBody(w: number, h: number, info: ImageInfo | undefined): SceneNode[] {
  if (info && isSafeImageSrc(info.src)) {
    const f = fitContain(w, h, info.w, info.h);
    return [{ t: 'image', x: f.x, y: f.y, w: f.w, h: f.h, src: info.src }];
  }
  // loading: "…"; failed or unknown (deleted asset, not signed in): "×"
  const mark = info && !info.failed ? '…' : '×';
  return [
    { t: 'rect', x: 0, y: 0, w, h, stroke: GREY, strokeWidth: 1.5, dash: [6, 4], fill: 'rgba(154,154,162,0.12)' },
    { t: 'text', x: 0, y: 0, w, h, text: mark, fontSize: Math.max(8, Math.min(w, h) * 0.4), fill: GREY },
  ];
}

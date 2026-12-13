/**
 * Renderer-independent drawing primitives. One scene description feeds the Konva canvas,
 * the SVG exporter and the thumbnails, so what you edit is exactly what you export.
 */
interface Paint {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  dash?: number[];
}

export type PolyNode = Paint & { t: 'poly'; points: number[]; closed: boolean };
export type CircleNode = Paint & { t: 'circle'; cx: number; cy: number; r: number };
export type RectNode = Paint & { t: 'rect'; x: number; y: number; w: number; h: number; radius?: number; /** Invisible area that receives pointer events. */ hit?: boolean };
export type TextNode = { t: 'text'; x: number; y: number; w: number; h: number; text: string; fontSize: number; fill: string };
/** Many separate line segments as ONE node (textures): flat [x1,y1,x2,y2,...]. */
export type SegsNode = { t: 'segs'; points: number[]; stroke: string; strokeWidth: number; opacity: number };
/** Many dots as ONE node: flat [x,y,...]. */
export type DotsNode = { t: 'dots'; points: number[]; r: number; fill: string; opacity: number };
/**
 * A raster picture (a user asset). `src` is ALWAYS a data: URL of a PNG, JPEG or WebP (see images.ts), so a scene stays
 * self-contained: the SVG export needs no network and the Konva canvas is never tainted. `x/y/w/h` is the already fitted box.
 */
export type ImageNode = { t: 'image'; x: number; y: number; w: number; h: number; src: string; opacity?: number };
export type GroupNode = {
  t: 'group';
  /** Element id for interactive groups. */
  id?: string;
  /** Position of the group's offset point (the element center). */
  x: number;
  y: number;
  rotation: number;
  offsetX: number;
  offsetY: number;
  /** Local box size in px (children are drawn in 0..w x 0..h). */
  w: number;
  h: number;
  locked: boolean;
  lockAspect: boolean;
  children: SceneNode[];
};

export type SceneNode = PolyNode | CircleNode | RectNode | TextNode | SegsNode | DotsNode | ImageNode | GroupNode;

export interface Scene {
  width: number;
  height: number;
  nodes: SceneNode[];
  /** Why the garment could not be drawn (unknown template or view), if so. */
  problem?: 'unknown-template' | 'view-unavailable';
}

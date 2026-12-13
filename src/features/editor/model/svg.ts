import { isSafeImageSrc } from './images';
import type { Scene, SceneNode } from './nodes';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v: number) => String(Math.round(v * 100) / 100);

function paint(node: { fill?: string; stroke?: string; strokeWidth?: number; opacity?: number; dash?: number[] }): string {
  const parts = [`fill="${esc(node.fill ?? 'none')}"`];
  if (node.stroke) parts.push(`stroke="${esc(node.stroke)}" stroke-width="${n(node.strokeWidth ?? 1)}" stroke-linejoin="round" stroke-linecap="round"`);
  if (node.opacity !== undefined) parts.push(`opacity="${n(node.opacity)}"`);
  if (node.dash) parts.push(`stroke-dasharray="${node.dash.map(n).join(' ')}"`);
  return parts.join(' ');
}

function pairs(points: number[]): string {
  const out: string[] = [];
  for (let i = 0; i + 1 < points.length; i += 2) out.push(`${n(points[i]!)},${n(points[i + 1]!)}`);
  return out.join(' ');
}

function node(nd: SceneNode): string {
  switch (nd.t) {
    case 'poly':
      return `<${nd.closed ? 'polygon' : 'polyline'} points="${pairs(nd.points)}" ${paint(nd)}/>`;
    case 'circle':
      return `<circle cx="${n(nd.cx)}" cy="${n(nd.cy)}" r="${n(nd.r)}" ${paint(nd)}/>`;
    case 'rect':
      return `<rect x="${n(nd.x)}" y="${n(nd.y)}" width="${n(nd.w)}" height="${n(nd.h)}"${nd.radius ? ` rx="${n(nd.radius)}"` : ''} ${paint(nd)}/>`;
    case 'text':
      return `<text x="${n(nd.x + nd.w / 2)}" y="${n(nd.y + nd.h / 2)}" font-size="${n(nd.fontSize)}" font-family="Geist, system-ui, sans-serif" font-weight="600" text-anchor="middle" dominant-baseline="central" fill="${esc(nd.fill)}">${esc(nd.text)}</text>`;
    case 'segs': {
      let d = '';
      for (let i = 0; i + 3 < nd.points.length; i += 4) d += `M${n(nd.points[i]!)} ${n(nd.points[i + 1]!)}L${n(nd.points[i + 2]!)} ${n(nd.points[i + 3]!)}`;
      return d ? `<path d="${d}" fill="none" stroke="${esc(nd.stroke)}" stroke-width="${n(nd.strokeWidth)}" opacity="${n(nd.opacity)}"/>` : '';
    }
    case 'dots': {
      const r = nd.r;
      let d = '';
      for (let i = 0; i + 1 < nd.points.length; i += 2) {
        const x = nd.points[i]!, y = nd.points[i + 1]!;
        d += `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`;
      }
      return d ? `<path d="${d}" fill="${esc(nd.fill)}" opacity="${n(nd.opacity)}"/>` : '';
    }
    case 'image':
      // Only an embedded PNG/JPEG/WebP data URL is ever written: no http(s), no javascript:, no other markup can get into the file.
      return isSafeImageSrc(nd.src)
        ? `<image x="${n(nd.x)}" y="${n(nd.y)}" width="${n(nd.w)}" height="${n(nd.h)}" href="${nd.src}" preserveAspectRatio="none"${nd.opacity !== undefined ? ` opacity="${n(nd.opacity)}"` : ''}/>`
        : '';
    case 'group':
      return `<g transform="translate(${n(nd.x)} ${n(nd.y)}) rotate(${n(nd.rotation)}) translate(${n(-nd.offsetX)} ${n(-nd.offsetY)})">${nd.children.map(node).join('')}</g>`;
  }
}

/** Serializes a scene to a standalone SVG string (used for export and thumbnails). All text is escaped. */
export function sceneToSvg(scene: Scene, background?: string): string {
  const bg = background ? `<rect width="${scene.width}" height="${scene.height}" fill="${esc(background)}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${scene.width} ${scene.height}" width="${scene.width}" height="${scene.height}">${bg}${scene.nodes.map(node).join('')}</svg>`;
}

export const svgToDataUrl = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Safe file name part from a design title. */
export function fileSlug(title: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return slug === '' ? 'design' : slug;
}

/** SVG thumbnail of a catalog part at its default size. */
export function partThumbnail(nodes: import('./nodes').SceneNode[], w: number, h: number): string {
  return svgToDataUrl(sceneToSvg({ width: w, height: h, nodes }));
}

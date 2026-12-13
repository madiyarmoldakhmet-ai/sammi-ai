export type Pt = readonly [number, number];
export const AXIS_X = 400;

export const mirrorX = (p: Pt, axis = AXIS_X): Pt => [2 * axis - p[0], p[1]];
export const flatten = (pts: readonly Pt[]): number[] => pts.flatMap((p) => [p[0], p[1]]);

/** Quadratic Bézier sampled into points (both endpoints included). */
export function quadCurve(p0: Pt, c: Pt, p1: Pt, steps = 18): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const d = t * t;
    out.push([a * p0[0] + b * c[0] + d * p1[0], a * p0[1] + b * c[1] + d * p1[1]]);
  }
  return out;
}

export function pointInPolygon(x: number, y: number, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const rot = (x: number, y: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};

/**
 * Parallel lines at `angleDeg`, `spacing` apart, clipped exactly to the polygon (scanline algorithm).
 * Returns flat [x1,y1,x2,y2,...] segments, so no renderer-side clipping is needed.
 */
export function hatchLines(polygon: readonly Pt[], angleDeg: number, spacing: number): number[] {
  const rp = polygon.map((p) => rot(p[0], p[1], -angleDeg));
  const ys = rp.map((p) => p[1]);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const out: number[] = [];
  for (let y = Math.ceil(minY / spacing) * spacing; y <= maxY; y += spacing) {
    const xs: number[] = [];
    for (let i = 0, j = rp.length - 1; i < rp.length; j = i++) {
      const [x1, y1] = rp[j]!;
      const [x2, y2] = rp[i]!;
      if ((y1 <= y && y < y2) || (y2 <= y && y < y1)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const [ax, ay] = rot(xs[k]!, y, angleDeg);
      const [bx, by] = rot(xs[k + 1]!, y, angleDeg);
      out.push(ax, ay, bx, by);
    }
  }
  return out;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic jittered grid of points inside the polygon (flat [x,y,...]). */
export function scatterDots(polygon: readonly Pt[], spacing: number, seed: number): number[] {
  const rnd = mulberry32(seed);
  const xs = polygon.map((p) => p[0]);
  const ys = polygon.map((p) => p[1]);
  const out: number[] = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += spacing) {
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += spacing) {
      const px = x + (rnd() - 0.5) * spacing * 0.7;
      const py = y + (rnd() - 0.5) * spacing * 0.7;
      if (pointInPolygon(px, py, polygon)) out.push(px, py);
    }
  }
  return out;
}

export function ellipsePoints(cx: number, cy: number, rx: number, ry: number, n = 40): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)] as Pt;
  });
}

/** Fits points (any scale) exactly into the 0..w x 0..h box. */
export function fitToBox(pts: readonly Pt[], w: number, h: number): Pt[] {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const sx = maxX === minX ? 1 : w / (maxX - minX);
  const sy = maxY === minY ? 1 : h / (maxY - minY);
  return pts.map((p) => [(p[0] - minX) * sx, (p[1] - minY) * sy] as Pt);
}

export function starPoints(w: number, h: number): Pt[] {
  const raw: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1 : 0.42;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    raw.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return fitToBox(raw, w, h);
}

export function heartPoints(w: number, h: number): Pt[] {
  const raw: Pt[] = [];
  for (let i = 0; i < 60; i++) {
    const t = (i / 60) * Math.PI * 2;
    raw.push([16 * Math.pow(Math.sin(t), 3), -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]);
  }
  return fitToBox(raw, w, h);
}

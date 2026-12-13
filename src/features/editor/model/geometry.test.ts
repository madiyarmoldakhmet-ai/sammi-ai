import { describe, expect, it } from 'vitest';
import { hatchLines, pointInPolygon, scatterDots, quadCurve, fitToBox, starPoints, type Pt } from './geometry';
import { hexToRgb, luminance, rgbToHex, shade } from './color';

const square: Pt[] = [[0, 0], [100, 0], [100, 100], [0, 100]];
const lShape: Pt[] = [[0, 0], [100, 0], [100, 40], [40, 40], [40, 100], [0, 100]];

describe('hatchLines', () => {
  it('clips horizontal lines to a square', () => {
    const l = hatchLines(square, 0, 10);
    expect(l.length % 4).toBe(0);
    for (let i = 0; i < l.length; i += 4) {
      expect(Math.abs(l[i + 2]! - l[i]!)).toBe(100);
      expect(l[i + 1]).toBe(l[i + 3]);
    }
  });
  it('keeps every segment midpoint inside a concave polygon at any angle', () => {
    for (const angle of [0, 45, 90, 55]) {
      const l = hatchLines(lShape, angle, 6);
      expect(l.length > 0).toBe(true);
      for (let i = 0; i < l.length; i += 4) {
        const mx = (l[i]! + l[i + 2]!) / 2, my = (l[i + 1]! + l[i + 3]!) / 2;
        expect(pointInPolygon(mx, my, lShape)).toBe(true);
      }
    }
  });
  it('does not draw across the notch of a concave polygon', () => {
    const l = hatchLines(lShape, 0, 5); // lines with y in (40,100) must only cover x 0..40
    for (let i = 0; i < l.length; i += 4) if (l[i + 1]! > 41) expect(Math.max(l[i]!, l[i + 2]!) <= 40.0001).toBe(true);
  });
});

describe('geometry helpers', () => {
  it('scatterDots is deterministic and inside the polygon', () => {
    const a = scatterDots(lShape, 8, 3), b = scatterDots(lShape, 8, 3);
    expect(a).toEqual(b);
    for (let i = 0; i < a.length; i += 2) expect(pointInPolygon(a[i]!, a[i + 1]!, lShape)).toBe(true);
  });
  it('quadCurve includes both endpoints', () => {
    const c = quadCurve([0, 0], [50, 100], [100, 0], 10);
    expect(c[0]).toEqual([0, 0]);
    expect(c[c.length - 1]).toEqual([100, 0]);
    expect(c.length).toBe(11);
  });
  it('fitToBox fills the box exactly', () => {
    const p = fitToBox(starPoints(50, 40), 50, 40);
    expect(Math.min(...p.map((q) => q[0]))).toBeCloseTo(0);
    expect(Math.max(...p.map((q) => q[0]))).toBeCloseTo(50);
    expect(Math.max(...p.map((q) => q[1]))).toBeCloseTo(40);
  });
});

describe('color', () => {
  it('round-trips hex and shades', () => {
    expect(rgbToHex(...hexToRgb('#7C3AED'))).toBe('#7C3AED');
    expect(shade('#808080', -1)).toBe('#000000');
    expect(shade('#808080', 1)).toBe('#FFFFFF');
    expect(luminance('#FFFFFF') > luminance('#7C3AED')).toBe(true);
  });
});

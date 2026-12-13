export const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

export function hexToRgb(hex: string): [number, number, number] {
  const h = HEX_COLOR.test(hex) ? hex : '#000000';
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

/** amount in -1..1: negative mixes toward black, positive toward white. */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const t = Math.max(-1, Math.min(1, amount));
  const target = t < 0 ? 0 : 255;
  const k = Math.abs(t);
  return rgbToHex(r + (target - r) * k, g + (target - g) * k, b + (target - b) * k);
}

/** Relative luminance 0..1 (sRGB). */
export function luminance(hex: string): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function readableOn(hex: string): string {
  return luminance(hex) > 0.45 ? '#111111' : '#FFFFFF';
}

/** Swatches offered in the UI (users can also pick any color). */
export const SWATCHES = [
  '#FFFFFF', '#E8E6E1', '#BFC0C5', '#6B6B73', '#111111',
  '#7C3AED', '#C7B8E8', '#1E2A4A', '#2F5D50', '#8A1C3A',
  '#C9A86A', '#D9534F', '#F0B429', '#3B82F6', '#F4C2C2',
];

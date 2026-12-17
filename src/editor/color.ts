// Color conversions for the color editor (RGB 0–255, HSL with h 0–360, s/l 0–100).
export type RGB = [number, number, number];

export const toHex = (rgb: RGB) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

export function fromHex(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join('') : m[1]!;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

export function toHsl([r, g, b]: RGB): RGB {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, Math.round(l * 100)];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [Math.round((h * 60 + 360) % 360), Math.round(s * 100), Math.round(l * 100)];
}

export function fromHsl([h, s, l]: RGB): RGB {
  const S = s / 100;
  const L = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = S * Math.min(L, 1 - L);
  const f = (n: number) => L - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255)) as RGB;
}

// Perceived distance and nearest color: in the model (spec 024 auto mapping picks by the same rule).
export { colorDistance, nearestColor } from '@/model/color-distance';

/** Hue (0–360), saturation and value (0–100), rounded. */
export function toHsv([r, g, b]: RGB): RGB {
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return [
    Math.round((h * 60 + 360) % 360),
    Math.round(max ? (d / max) * 100 : 0),
    Math.round((max / 255) * 100),
  ];
}

/** Any CSS color the browser knows (hex, rgb(), hsl(), names like "teal") → RGB; null if not one. */
export function parseCssColor(text: string): RGB | null {
  const t = text.trim();
  if (!t) return null;
  const hex = fromHex(t);
  if (hex) return hex;
  if (typeof document === 'undefined') return null;
  const g = document.createElement('canvas').getContext('2d');
  if (!g) return null;
  // The browser parses it: an unknown color leaves fillStyle as it was, so try two starting values.
  const read = (start: string) => {
    g.fillStyle = start;
    g.fillStyle = t;
    return g.fillStyle;
  };
  const a = read('#000000'),
    b = read('#ffffff');
  if (a !== b) return null;
  if (/^#[0-9a-f]{6}$/i.test(a)) return fromHex(a);
  const r = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(a);
  return r ? [Number(r[1]), Number(r[2]), Number(r[3])] : null;
}

/** Hue (degrees), saturation and value (0–100) → RGB. */
export function fromHsv([h, s, v]: RGB): RGB {
  const c = (v / 100) * (s / 100),
    x = c * (1 - Math.abs((((((h % 360) + 360) % 360) / 60) % 2) - 1)),
    m = v / 100 - c;
  const k = Math.floor((((h % 360) + 360) % 360) / 60);
  const [r, g, b] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][k]!;
  return [r!, g!, b!].map((n) => Math.round((n + m) * 255)) as RGB;
}

/** A typed color: `hsv(h, s, v)` (s and v in %, signs optional), or any CSS color. */
export function parseColorText(text: string): RGB | null {
  const m =
    /^\s*hsv\(\s*([\d.]+)\s*(?:deg|°)?\s*[, ]\s*([\d.]+)\s*%?\s*[, ]\s*([\d.]+)\s*%?\s*\)\s*$/i.exec(
      text,
    );
  if (m) {
    const [h, s, v] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return s <= 100 && v <= 100 ? fromHsv([h, s, v]) : null;
  }
  return parseCssColor(text);
}

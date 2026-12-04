// Colours from an FPP block's reference picture (spec 056, prototype I's Colour step): its main
// colours (k-means on a grid of samples, seeded far apart, darkest first) and each patch's nearest.
import type { Pt } from './sew';
import { inPoly } from './geom';
import { colorAt, toImg, type Mapping, type Work } from './picture';
import { samplesOf } from './carve';

export type Rgb = [number, number, number];
const d2 = (a: Rgb, b: Rgb) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** k main colours of the picture inside `outline` (block units), darkest first; [] if too little. */
export function mainColours(
  w: Work,
  m: Mapping,
  outline: Pt[],
  size: [number, number],
  k: number,
): Rgb[] {
  const pts: Rgb[] = [];
  const n = 70;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const p: Pt = [((i + 0.5) / n) * size[0], ((j + 0.5) / n) * size[1]];
      if (!inPoly(outline, p)) continue;
      const c = colorAt(w, toImg(m, p));
      if (c) pts.push(c);
    }
  if (pts.length < k) return [];
  const cs: Rgb[] = [pts[Math.floor(pts.length / 2)]!];
  while (cs.length < k) {
    let far = pts[0]!,
      fd = -1;
    for (const q of pts) {
      const d = Math.min(...cs.map((c) => d2(c, q)));
      if (d > fd) {
        fd = d;
        far = q;
      }
    }
    cs.push(far);
  }
  for (let it = 0; it < 12; it++) {
    const sum = cs.map(() => [0, 0, 0, 0]);
    for (const q of pts) {
      const bi = nearest(cs, q);
      const s = sum[bi]!;
      s[0]! += q[0];
      s[1]! += q[1];
      s[2]! += q[2];
      s[3]!++;
    }
    sum.forEach((s, i) => {
      if (s[3]) cs[i] = [s[0]! / s[3], s[1]! / s[3], s[2]! / s[3]];
    });
  }
  const round = (c: Rgb): Rgb => [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])];
  const seen = new Set<string>();
  return cs
    .map(round)
    .sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]))
    .filter((c) => {
      const key = c.join(',');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
/** Index of the colour in `cs` nearest `q`. */
export function nearest(cs: Rgb[], q: Rgb): number {
  let bi = 0,
    bd = Infinity;
  cs.forEach((c, i) => {
    const d = d2(c, q);
    if (d < bd) {
      bd = d;
      bi = i;
    }
  });
  return bi;
}
/** A patch's mean picture colour, or null off the picture. */
export function meanColour(poly: Pt[], w: Work, m: Mapping, blockSize: number): Rgb | null {
  const { pts } = samplesOf(poly, w, m, blockSize);
  if (!pts.length) return null;
  return [0, 1, 2].map((i) => pts.reduce((a, q) => a + q.c[i]!, 0) / pts.length) as Rgb;
}
export const hexOf = (c: Rgb) =>
  `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

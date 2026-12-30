// Borders round a quilt shape (spec 055 User Story 2): each grows out from the shape's straight
// outline, border 1 against the blocks, its rings mitred at every corner (owner, 2026-12-18 and
// 2026-12-25; the bands in them butt for Long horizontal and Long vertical: `plainBands`).
// Curved shapes take none for now (owner, 2026-12-29). A hexagonal tree skirt's borders go round
// its outside, the slit running out through them; the hole stays as it is.
import type { Pt } from '../geometry/path';
import type { QuiltShape } from '../schema/quilt';
import {
  cornersOf,
  grownSkirt,
  isSkirt,
  isStraight,
  pathOf,
  shapeOutline,
  skirtOutside,
} from './shape';

/** +1 or −1: which way round the polygon runs (the sign of its area). */
export const turning = (poly: readonly Pt[]) => {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [p, q] = [poly[i]!, poly[(i + 1) % poly.length]!];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.sign(a) || 1;
};

/** Side `i`'s outward unit normal (side i runs from corner i to the next). */
export function outward(poly: readonly Pt[], i: number, s = turning(poly)): Pt {
  const [p, q] = [poly[i]!, poly[(i + 1) % poly.length]!];
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
  const l = Math.hypot(dx, dy) || 1;
  return [(s * dy) / l, (-s * dx) / l];
}

/**
 * The polygon moved in by `d` on every side (out when `d` is negative), corners mitred; null when
 * a side would turn inside out (moving in: the shape is too small; moving out: an inward corner
 * closes up).
 */
export function inset(poly: readonly Pt[], d: number): Pt[] | null {
  const n = poly.length;
  const s = turning(poly);
  // Each side moved in: a point on it and its direction.
  const sides = poly.map((p, i) => {
    const q = poly[(i + 1) % n]!;
    const m = outward(poly, i, s);
    return { p: [p[0] - m[0] * d, p[1] - m[1] * d] as Pt, v: [q[0] - p[0], q[1] - p[1]] as Pt };
  });
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const A = sides[(i - 1 + n) % n]!;
    const B = sides[i]!;
    const den = A.v[0] * B.v[1] - A.v[1] * B.v[0];
    if (Math.abs(den) < 1e-12 * Math.hypot(...A.v) * Math.hypot(...B.v)) {
      out.push(B.p);
      continue;
    }
    const t = ((B.p[0] - A.p[0]) * B.v[1] - (B.p[1] - A.p[1]) * B.v[0]) / den;
    out.push([A.p[0] + A.v[0] * t, A.p[1] + A.v[1] * t]);
  }
  // A side that now runs backwards: too wide.
  for (let i = 0; i < n; i++) {
    const [p, q] = [out[i]!, out[(i + 1) % n]!];
    const v = sides[i]!.v;
    if ((q[0] - p[0]) * v[0] + (q[1] - p[1]) * v[1] <= 0) return null;
  }
  return out;
}

export interface Ring {
  /** The border's inside edge (the shape, or the border within it) and its outside edge. */
  inner: Pt[];
  outer: Pt[];
  width: number;
}

/**
 * Each border's ring, innermost first, growing out from `base`. Stops at the first border too wide
 * for an inward corner (`tooWide`: its index), which isn't drawn, nor any outside it.
 */
export function borderRings(
  base: readonly Pt[],
  widths: readonly number[],
): { rings: Ring[]; tooWide?: number } {
  const rings: Ring[] = [];
  let at = base.slice();
  let d = 0;
  for (const [i, w] of widths.entries()) {
    const width = Math.max(0, w);
    d += width;
    const outer = width ? inset(base, -d) : at;
    if (!outer) return { rings, tooWide: i };
    rings.push({ inner: at, outer, width });
    at = outer;
  }
  return { rings };
}

/** Whether a shape takes borders: straight outlines and the hexagonal tree skirt, for now. */
export const takesBorders = (s: QuiltShape) =>
  s.kind === 'hexSkirt' || (!isSkirt(s.kind) && isStraight(shapeOutline(s)));

/** What a shape's borders grow from, its middle at `middle`: a straight outline's corners, or a
 *  hexagonal tree skirt's outside (its keyhole would close up); null for curves. */
export function borderBase(s: QuiltShape, middle: Pt): Pt[] | null {
  if (s.kind === 'hexSkirt') return skirtOutside(s, middle);
  return takesBorders(s) ? cornersOf(shapeOutline(s, middle)) : null;
}

/** The finished quilt's edge, `d` of borders out from the shape: the outermost ring's outside, or
 *  a hexagonal tree skirt's keyhole in its grown hexagon. */
export function finishedEdge(s: QuiltShape, middle: Pt, outer: readonly Pt[], d: number) {
  return s.kind === 'hexSkirt' ? shapeOutline(grownSkirt(s, d), middle) : pathOf(outer);
}

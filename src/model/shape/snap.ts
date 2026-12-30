// Where a quilt shape's middle snaps on its layout (spec 055, owner 2026-12-25): the layout's spaces,
// not the blocks in them. Every corner, the middle of every side (sashing's too) and the middle of
// every space (blocks, sashing, cornerstones, patches); within a fixed 8 px on screen (owner,
// 2026-12-29), Alt never snaps.
import { SHAPE_OUTLINE } from '../blocks/shape';
import { dist, signedArea, type Pt } from '../geometry/path';
import type { Slot } from '../layout/slots';
import { polygonOf } from './measure';

/** Snap gravity in screen pixels (owner, 2026-12-25: 8 px approved; fixed, 2026-12-29). */
export const SNAP_PX = 8;

const UNIT_OUTLINE: Partial<Record<string, Pt[]>> = {
  rect: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  ...SHAPE_OUTLINE,
};
const UNIT_MIDDLE: Partial<Record<string, Pt>> = { triangle: [0.5, 2 / 3] };
const mapUnit = (s: Slot, u: Pt): Pt => {
  const t = s.transform;
  return [t[0] * u[0] + t[2] * u[1] + t[4], t[1] * u[0] + t[3] * u[1] + t[5]];
};

/** A space's whole outline, even where an edge trims it; null for setting and irregular pieces
 *  (their outline is all there is). */
export function spacePolygon(s: Slot): Pt[] | null {
  return UNIT_OUTLINE[s.shape]?.map((u) => mapUnit(s, u)) ?? null;
}

/** Snap points of `slots` (whole spaces, as the repeat makes them). */
export function snapPoints(slots: readonly Slot[]): Pt[] {
  const seen = new Map<string, Pt>();
  const add = (p: Pt) => seen.set(`${p[0].toFixed(3)},${p[1].toFixed(3)}`, p);
  const half = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (const s of slots) {
    const poly = spacePolygon(s);
    if (poly) {
      poly.forEach((p, i) => {
        add(p);
        add(half(p, poly[(i + 1) % poly.length]!));
      });
      add(mapUnit(s, UNIT_MIDDLE[s.shape] ?? [0.5, 0.5]));
      continue;
    }
    // Other spaces: their corners, the middles of their straight sides, their centroid.
    let start: Pt | null = null;
    let prev: Pt | null = null;
    for (const c of s.outline) {
      if (c[0] === 'Z') {
        if (prev && start) add(half(prev, start));
        continue;
      }
      const p: Pt = c[0] === 'C' ? [c[5], c[6]] : [c[1], c[2]];
      add(p);
      if (c[0] === 'M') start = p;
      else if (prev && c[0] === 'L') add(half(prev, p));
      prev = p;
    }
    const pts = polygonOf(s.outline);
    const a = -signedArea(pts);
    if (Math.abs(a) > 1e-9) {
      let [cx, cy] = [0, 0];
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length]!;
        const k = p[0] * q[1] - q[0] * p[1];
        cx += (p[0] + q[0]) * k;
        cy += (p[1] + q[1]) * k;
      });
      add([cx / (6 * a), cy / (6 * a)]);
    }
  }
  return [...seen.values()];
}

/** The nearest of `pts` to `p` within `reach`, or null. */
export function snapTo(p: Pt, pts: readonly Pt[], reach: number): Pt | null {
  let best: Pt | null = null;
  let d = reach;
  for (const q of pts) {
    const e = dist(p, q);
    if (e < d) [best, d] = [q, e];
  }
  return best;
}

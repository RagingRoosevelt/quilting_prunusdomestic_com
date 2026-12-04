// Small geometry helpers for the FPP editor (spec 056), from prototype I's fpp-draw.js. Points are
// [x, y] in block units (inches or cm as the block's size).
import type { Pt } from './sew';

export const EPS = 1e-7;
export const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
export const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
export const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
export const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lerp = (a: Pt, b: Pt, t: number): Pt => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
export const unit = (v: Pt): Pt | null => {
  const L = Math.hypot(v[0], v[1]);
  return L < 1e-12 ? null : [v[0] / L, v[1] / L];
};
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export type Seg = [Pt, Pt];

/** Where segment a-b meets c-d: [t on ab, u on cd] (ends included), or null. */
export function meet(a: Pt, b: Pt, c: Pt, d: Pt): [number, number] | null {
  const r = sub(b, a),
    s = sub(d, c);
  const den = cross(r, s);
  if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(c, a), s) / den;
  const u = cross(sub(c, a), r) / den;
  return t > -EPS && t < 1 + EPS && u > -EPS && u < 1 + EPS
    ? [clamp(t, 0, 1), clamp(u, 0, 1)]
    : null;
}

/** The nearest point on any segment to p, within r, or null. */
export function nearestOn(segs: Seg[], p: Pt, r: number): Pt | null {
  let best: Pt | null = null,
    bd = r;
  for (const [a, b] of segs) {
    const ab = sub(b, a);
    const L2 = dot(ab, ab);
    const t = L2 ? clamp(dot(sub(p, a), ab) / L2, 0, 1) : 0;
    const q = lerp(a, b, t);
    const d = dist(q, p);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  return best;
}

/** Where these segments cross or touch. */
export function crossings(segs: Seg[]): Pt[] {
  const out: Pt[] = [];
  if (segs.length > 300) return out; // shortcut: quadratic; a crowded drawing skips crossings
  for (let i = 0; i < segs.length; i++)
    for (let j = i + 1; j < segs.length; j++) {
      const m = meet(segs[i]![0], segs[i]![1], segs[j]![0], segs[j]![1]);
      if (m) out.push(lerp(segs[i]![0], segs[i]![1], m[0]));
    }
  return out;
}

export function inPoly(poly: Pt[], p: Pt): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!,
      [xj, yj] = poly[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}

/** A polygon's sides as segments. */
export const sides = (poly: Pt[]): Seg[] =>
  poly.map((p, i): Seg => [p, poly[(i + 1) % poly.length]!]);

/**
 * The first hit going from `from` straight on past `e` (the ray e → beyond), among `segs`, or null.
 * Used to run a line's free end on to the next line.
 */
export function rayHit(e: Pt, from: Pt, segs: Seg[]): Pt | null {
  const d = unit(sub(e, from));
  if (!d) return null;
  const far = add(e, mul(d, 1e6));
  let best = Infinity;
  for (const [c, f] of segs) {
    const m = meet(e, far, c, f);
    if (m && m[0] * 1e6 > 1e-9 && m[0] * 1e6 < best) best = m[0] * 1e6;
  }
  return Number.isFinite(best) ? add(e, mul(d, best)) : null;
}

// An FPP block copied in another shape (spec 056 FR-007): its seams stretched to the new block (the
// drawing is 0…1 across the block, so it stretches as it is) and cut to the new shape's outline;
// seams wholly outside go. Patches, colors and sections then follow through `applySeamEdit`.
import type { Drawing } from '../schema/block';
import type { Pt } from './sew';
import { cross, dist, lerp, sub } from './geom';

/** Segment a-b clipped to a convex polygon (any winding), or null when none of it is inside. */
export function clipToConvex(a: Pt, b: Pt, poly: Pt[]): [Pt, Pt] | null {
  let t0 = 0,
    t1 = 1;
  const d = sub(b, a);
  // The polygon's winding: inside is on this side of each edge.
  let area = 0;
  poly.forEach((p, i) => (area += cross(p, poly[(i + 1) % poly.length]!)));
  const sgn = area >= 0 ? 1 : -1;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!,
      q = poly[(i + 1) % poly.length]!;
    const e = sub(q, p);
    const num = sgn * cross(e, sub(a, p));
    const den = sgn * cross(e, d);
    if (Math.abs(den) < 1e-12) {
      if (num < -1e-12) return null; // parallel and outside
      continue;
    }
    const t = -num / den;
    if (den > 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  const A = lerp(a, b, t0),
    B = lerp(a, b, t1);
  return dist(A, B) > 1e-9 ? [A, B] : null;
}

/**
 * The drawing cut to `outline` (normalized 0…1 points). Straight seams only (FPP); nodes no seam uses
 * any more go, and a seam's end moved to the outline gets a node of its own.
 */
export function cutToOutline(d: Drawing, outline: Pt[], newId: () => string): Drawing {
  const at = new Map(d.nodes.map((n) => [n.id, [n.x, n.y] as Pt]));
  const nodes = new Map<string, Pt>();
  const segments: Drawing['segments'] = [];
  const node = (orig: string, p: Pt, was: Pt) => {
    if (dist(p, was) < 1e-9) {
      nodes.set(orig, p);
      return orig;
    }
    const id = newId();
    nodes.set(id, p);
    return id;
  };
  for (const s of d.segments) {
    if (s.kind !== 'line') continue;
    const a = at.get(s.from),
      b = at.get(s.to);
    if (!a || !b) continue;
    const c = clipToConvex(a, b, outline);
    if (!c) continue;
    segments.push({ id: s.id, kind: 'line', from: node(s.from, c[0], a), to: node(s.to, c[1], b) });
  }
  return { nodes: [...nodes].map(([id, [x, y]]) => ({ id, x, y })), segments };
}

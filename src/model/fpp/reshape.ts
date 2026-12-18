// An FPP block copied in another shape (spec 056 FR-007): its seams stretched to the new block (the
// drawing is 0…1 across the block, so it stretches as it is) and cut to the new shape's outline;
// seams wholly outside go. Patches, colors and sections then follow through `applySeamEdit`.
import type { Drawing } from '../schema/block';
import { SHAPE_OUTLINE, shapeSize, type BlockShape } from '../blocks/shape';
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

/** A segment lying along one of the outline's sides (that side is the block's edge already). */
function alongEdge([a, b]: [Pt, Pt], outline: Pt[]): boolean {
  return outline.some((p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    const e = sub(q, p),
      l = dist(p, q);
    return Math.abs(cross(e, sub(a, p))) / l < 1e-7 && Math.abs(cross(e, sub(b, p))) / l < 1e-7;
  });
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
    if (!c || alongEdge(c, outline)) continue;
    segments.push({ id: s.id, kind: 'line', from: node(s.from, c[0], a), to: node(s.to, c[1], b) });
  }
  return { nodes: [...nodes].map(([id, [x, y]]) => ({ id, x, y })), segments };
}

/**
 * Where a block goes on a new one: its design units × `s`, moved by `t` (new design units), then
 * turned `r` degrees (clockwise on screen) about its middle.
 */
export interface Placement {
  s: number;
  t: Pt;
  r?: number;
}

/** The old block centred on the new one at its own size. */
export const centred = (from: [number, number], to: [number, number]): Placement => ({
  s: 1,
  t: [(to[0] - from[0]) / 2, (to[1] - from[1]) / 2],
});

/** A normalized point of a `from`-sized block, placed on a `to`-sized one (normalized). */
export function placePoint(
  p: readonly [number, number],
  from: [number, number],
  to: [number, number],
  { s, t, r = 0 }: Placement,
): Pt {
  let x = p[0] * from[0] * s + t[0],
    y = p[1] * from[1] * s + t[1];
  if (r) {
    const cx = t[0] + (from[0] * s) / 2,
      cy = t[1] + (from[1] * s) / 2;
    const a = (r * Math.PI) / 180,
      dx = x - cx,
      dy = y - cy;
    x = cx + dx * Math.cos(a) - dy * Math.sin(a);
    y = cy + dx * Math.sin(a) + dy * Math.cos(a);
  }
  return [x / to[0], y / to[1]];
}

/** A picture's frame (normalized, turned `rotate` about its middle) placed on the new block. */
export function placeFrame(
  f: { x: number; y: number; w: number; h: number },
  rotate: number | undefined,
  from: [number, number],
  to: [number, number],
  place: Placement,
): { frame: { x: number; y: number; w: number; h: number }; rotate: number } {
  const [cx, cy] = placePoint([f.x + f.w / 2, f.y + f.h / 2], from, to, place);
  const w = (f.w * from[0] * place.s) / to[0],
    h = (f.h * from[1] * place.s) / to[1];
  const turn = (((((rotate ?? 0) + (place.r ?? 0) + 180) % 360) + 360) % 360) - 180;
  return { frame: { x: cx - w / 2, y: cy - h / 2, w, h }, rotate: turn };
}

/** A path's points placed (scale and move only, so arcs keep their sweep). */
export function placePath<C extends readonly (string | number)[]>(
  path: readonly C[],
  f: (p: [number, number]) => Pt,
): C[] {
  return path.map((c) => {
    const out: (string | number)[] = [c[0]!];
    const n = c[0] === 'A' ? 2 : c.length - 1; // A: x, y, then the sweep
    for (let i = 1; i < 1 + n; i += 2) out.push(...f([c[i] as number, c[i + 1] as number]));
    return [...out, ...c.slice(1 + n)] as unknown as C;
  });
}

/** The copy's size in a shape (undefined: square), as wide as the block. */
export const shapedSize = (
  shape: BlockShape | undefined,
  size: [number, number],
): [number, number] => (shape ? shapeSize(shape, 'width', size[0]) : [size[0], size[0]]);

/** A shape's outline, normalized (undefined: square). */
export const outlineOf = (shape: BlockShape | undefined): Pt[] =>
  shape
    ? SHAPE_OUTLINE[shape].map(([x, y]): Pt => [x, y])
    : [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];

/**
 * A drawing with its block's outline (normalized) added as seams: once the block is moved or scaled
 * on another, its edge is a seam wherever it falls inside the new one.
 */
export function withOutline(d: Drawing, outline: Pt[], newId: () => string): Drawing {
  const ids = outline.map(() => newId());
  return {
    nodes: [...d.nodes, ...outline.map(([x, y], i) => ({ id: ids[i]!, x, y }))],
    segments: [
      ...d.segments,
      ...ids.map((from, i) => ({
        id: newId(),
        kind: 'line' as const,
        from,
        to: ids[(i + 1) % ids.length]!,
      })),
    ],
  };
}

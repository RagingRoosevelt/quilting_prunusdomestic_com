// Designs C and D: the layout under a shape is a window onto the design repeated without end (the
// original quilt laid edge to edge). The window is only as big as the shape needs; moving the shape
// slides the window by whole steps of the layout's own repeat instead of growing it.
import { produce } from 'immer';
import type { Pt } from '@/model/geometry/path';
import { generateFor, type Slot } from '@/model/layout/slots';
import type { Quilt } from '@/model/schema/quilt';
import { polygonOf } from './shape';

const mid = (s: Slot): Pt => {
  const t = s.transform;
  return [t[0] * 0.5 + t[2] * 0.5 + t[4], t[1] * 0.5 + t[3] * 0.5 + t[5]];
};
// Keys on a 1/64 in grid: quilt sizes are whole 64ths or irrational, never halfway between.
const k64 = (v: number) => Math.round(v * 64);
/** What a space is, apart from where: kind, shape, its turn and size. Not its alternate class: a
 *  checkerboard's changes with every step, and where a space is already tells it. */
const sort = (s: Slot) => `${s.kind}/${s.shape}/${s.transform.slice(0, 4).map(k64).join(',')}`;
const at = (s: Slot, d: Pt = [0, 0]) => {
  const m = mid(s);
  return `${sort(s)}@${k64(m[0] + d[0])},${k64(m[1] + d[1])}`;
};

/** Whether the layout has columns and rows to grow. */
export const canGrow = (q: Quilt) =>
  typeof (q.layout as { cols?: unknown }).cols === 'number' &&
  typeof (q.layout as { rows?: unknown }).rows === 'number';

const sized = (q: Quilt, cols: number, rows: number) =>
  produce(q, (d) => {
    Object.assign(d.layout, { cols, rows });
  });

/** How a layout repeats. */
export interface Lattice {
  /** Width added by a column, height by a row. */
  pitch: Pt;
  /** Columns and rows the layout repeats by (on-point rows, brick rows: maybe 2). */
  step: [number, number];
  /** Also repeats half a column across and half a row down at once (On-Point: the blocks between
   *  take the blocks' places), so a window may start on half steps. */
  diagonal: boolean;
  /** How far in from each side (left, top, right, bottom) the layout's own edge reaches: setting
   *  triangles, corner pieces; nothing past it differs from the repeat. */
  edge: [number, number, number, number];
  /** The base quilt's top left. */
  origin: Pt;
  /** The design's repeat: the base quilt's columns and rows. */
  period: Pt;
  /** Width and height with no columns or rows: what `pitch` times the count is added to. */
  extra: Pt;
  /** What edge pieces are (`sort` keys found only at the edge), so a window can test them against
   *  the shape itself; null when some edge piece is like a space inside (then `edge` is used). */
  edgeSorts: Set<string> | null;
}

const lattices = new WeakMap<Quilt, Lattice>();
/** How the base quilt's layout repeats, measured from the layout itself. */
export function latticeOf(base: Quilt): Lattice {
  const known = lattices.get(base);
  if (known) return known;
  const { cols: C, rows: R } = base.layout as unknown as { cols: number; rows: number };
  const box = (c: number, r: number) => generateFor(sized(base, c, r)).center;
  const a = box(C + 1, R + 1);
  const b = box(C + 2, R + 2);
  const pitch: Pt = [b[2] - a[2], b[3] - a[3]];
  const origin: Pt = [a[0], a[1]];
  // A big copy to see which steps map the layout onto itself, away from its edges.
  const T = generateFor(sized(base, C + 6, R + 6));
  const [x0, y0, x1, y1] = T.center;
  const seen = new Set(T.slots.map((s) => at(s)));
  const inner = (p: Pt) =>
    p[0] > x0 + pitch[0] - 1e-6 &&
    p[0] < x1 - pitch[0] + 1e-6 &&
    p[1] > y0 + pitch[1] - 1e-6 &&
    p[1] < y1 - pitch[1] + 1e-6;
  const repeats = (d: Pt) =>
    T.slots.every((s) => {
      const m = mid(s);
      return !inner(m) || !inner([m[0] + d[0], m[1] + d[1]]) || seen.has(at(s, d));
    });
  const sx = [1, 2, 3, 4].find((n) => repeats([n * pitch[0], 0])) ?? C;
  const sy = [1, 2, 3, 4].find((n) => repeats([0, n * pitch[1]])) ?? R;
  const diagonal = sx === 1 && sy === 1 && repeats([pitch[0] / 2, pitch[1] / 2]);
  // Edge pieces: spaces with no like space a step away across or down, on either side.
  const [dx, dy] = [sx * pitch[0], sy * pitch[1]];
  const edge: [number, number, number, number] = [0, 0, 0, 0];
  const inside = new Set<string>();
  const edgeOnly = new Set<string>();
  for (const s of T.slots) {
    const across = seen.has(at(s, [dx, 0])) || seen.has(at(s, [-dx, 0]));
    const down = seen.has(at(s, [0, dy])) || seen.has(at(s, [0, -dy]));
    if (across && down) {
      inside.add(sort(s));
      continue;
    }
    edgeOnly.add(sort(s));
    const p = polygonOf(s.outline);
    const xs = p.map((q) => q[0]);
    const ys = p.map((q) => q[1]);
    const [bx0, by0, bx1, by1] = [
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs),
      Math.max(...ys),
    ];
    if (bx0 < x0 + 1e-6) edge[0] = Math.max(edge[0], bx1 - x0);
    if (by0 < y0 + 1e-6) edge[1] = Math.max(edge[1], by1 - y0);
    if (bx1 > x1 - 1e-6) edge[2] = Math.max(edge[2], x1 - bx0);
    if (by1 > y1 - 1e-6) edge[3] = Math.max(edge[3], y1 - by0);
  }
  const out: Lattice = {
    pitch,
    step: [sx, sy],
    diagonal,
    edge,
    origin,
    period: [C * pitch[0], R * pitch[1]],
    extra: [a[2] - a[0] - (C + 1) * pitch[0], a[3] - a[1] - (R + 1) * pitch[1]],
    edgeSorts: [...edgeOnly].some((k) => inside.has(k)) ? null : edgeOnly,
  };
  lattices.set(base, out);
  return out;
}

/** The window's edge pieces (setting triangles, corners), or null when they can't be told. */
export function edgePieces(q: Quilt, L: Lattice): Slot[] | null {
  const e = L.edgeSorts;
  return e ? generateFor(q).slots.filter((s) => e.has(sort(s))) : null;
}

const wrap = (v: number, o: number, p: number) => o + ((((v - o) % p) + p) % p);

/**
 * A `cols` × `rows` window onto the repeated design, its top left `shift` columns and rows from
 * the base quilt's (whole steps of the lattice). Every space takes the base space at its place in
 * the repeat (sashing and setting pieces too); spaces the base doesn't have in that place (an
 * on-point quilt's edge, where the repeat has a block) take the nearest like one.
 */
export function windowAt(base: Quilt, cols: number, rows: number, shift: [number, number]): Quilt {
  const L = latticeOf(base);
  const g0 = generateFor(base);
  const filled = g0.slots.filter((s) => base.layers[0].slots[s.id]);
  const groups = new Map<string, Slot[]>();
  for (const s of filled) {
    const k = sort(s);
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  const off: Pt = [shift[0] * L.pitch[0], shift[1] * L.pitch[1]];
  const [Px, Py] = L.period;
  // Distance across the seam of the repeat counts too.
  const near = (a: number, b: number, p: number) => {
    const d = Math.abs(a - b) % p;
    return Math.min(d, p - d);
  };
  return produce(sized(base, cols, rows), (d) => {
    d.layers[0].slots = {};
    for (const s of generateFor(d).slots) {
      const m = mid(s);
      const w: Pt = [wrap(m[0] + off[0], L.origin[0], Px), wrap(m[1] + off[1], L.origin[1], Py)];
      let best: Slot | null = null;
      let bd = Infinity;
      const like =
        groups.get(sort(s)) ?? filled.filter((o) => o.kind === s.kind && o.shape === s.shape);
      for (const o of like) {
        const om = mid(o);
        const e = Math.hypot(near(om[0], w[0], Px), near(om[1], w[1], Py));
        if (e < bd) [best, bd] = [o, e];
      }
      if (best) d.layers[0].slots[s.id] = { ...base.layers[0].slots[best.id]! };
    }
  });
}

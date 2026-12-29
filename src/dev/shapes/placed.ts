// Designs C and D (owner, 2026-12-18): the layout slides under the shape, so there is always quilt
// under it; block size and shape size are picked separately. Owner, 2026-12-25: the layout is only
// as big as the shape needs, and moving the shape moves which part of the repeat is under it
// (modulo the repeat) rather than growing the layout.
import { produce } from 'immer';
import type { Pt } from '@/model/geometry/path';
import { generateFor } from '@/model/layout/slots';
import type { Quilt } from '@/model/schema/quilt';
import { canGrow, edgePieces, latticeOf, windowAt } from './grow';
import {
  insideShare,
  measure,
  outline,
  polygonOf,
  spacePolygon,
  type CustomShape,
  type QuiltShape,
} from './shape';

type L = { style: string; block?: number | [number, number]; width?: number; height?: number };

/** The layout's block size (width), or null when it has none (strip quilts). */
export function blockSizeOf(q: Quilt): number | null {
  const l = q.layout as L;
  if (Array.isArray(l.block)) return l.block[0];
  if (typeof l.block === 'number') return l.block;
  if (typeof l.width === 'number') return l.width;
  return null;
}

/**
 * The quilt with its blocks at `size` (proportions kept), no borders of its own and, for layouts
 * with an uneven edge (On-Point, Diamond Point), blocks trimmed straight at it: under a shape the
 * layout's edge is never seen (the shape's edge replaces it), and setting triangles would only keep
 * the layout half a step bigger than the shape on every side.
 */
export function shapedBase(q: Quilt, size: number | null): Quilt {
  const now = blockSizeOf(q);
  return produce(q, (d) => {
    d.borders = [];
    const edge = (d.layout as { edge?: unknown }).edge;
    if (edge && typeof edge === 'object' && 'finish' in edge) edge.finish = 'trim';
    if (!size || !now || size === now) return;
    const k = size / now;
    const l = d.layout as unknown as Record<string, unknown>;
    for (const f of ['block', 'width', 'height', 'top', 'side']) {
      const v = l[f];
      if (typeof v === 'number') l[f] = v * k;
      else if (Array.isArray(v)) l[f] = v.map((x: number) => x * k);
    }
  });
}

/**
 * The layout under the shape: a window onto the repeated design, only as big as the shape needs.
 * It starts just covering the shape's box, then takes a step more on any side where the shape
 * reaches an edge piece (setting triangles, corners: they're not in the repeat). `shape.center` is
 * in the design's coordinates (the base quilt's, repeated without end); the result's shape is in
 * the window's, which sits at `origin` in the design: add it to a center moved on the window.
 * With `whole` (whole blocks trimmed straight at the outline), the window also takes in every space
 * the shape touches (blocks, sashing) in full: each is made whole, so it may reach past the shape.
 */
export function placed(
  base: Quilt,
  shape: QuiltShape,
  customs: readonly CustomShape[],
  cache: Map<string, Quilt>,
  whole = false,
): { quilt: Quilt; shape: QuiltShape; origin: Pt } {
  const [x0, y0, x1, y1] = generateFor(base).center;
  if (!canGrow(base) || x1 <= x0 || y1 <= y0) return { quilt: base, shape, origin: [0, 0] };
  const L = latticeOf(base);
  const half = (n: number) => Math.round(n * 2) / 2;
  const [C, R] = [half(L.period[0] / L.pitch[0]), half(L.period[1] / L.pitch[1])];
  // Layouts with an uneven edge take half columns and rows: the far side steps by half a block.
  const by = (base.layout as { edge?: unknown }).edge ? 0.5 : 1;
  const path = outline(shape, customs);
  const box = measure(path).box;
  // Edge pieces tested against the shape itself; otherwise kept a whole edge's depth away.
  const exact = L.edgeSorts !== null;
  const e = exact ? [0, 0, 0, 0] : L.edge;
  // The window starts a whole number of the layout's steps from the base quilt (or, where the
  // layout repeats on the diagonal, half a step across and down from one: whichever is smaller).
  const first = (lo: number, o: number, p: number, n: number, h: number) =>
    n * Math.floor(((lo - o) / p - h) / n) + h;
  // Columns and rows from the window's start to reach past the far side.
  const need = (hi: number, s: number, o: number, x: number, p: number) =>
    Math.max(1, Math.ceil((hi - s * p - o - x) / p / by - 1e-9) * by);
  const start = (h: number) => {
    const sx = first(box[0] - e[0]!, L.origin[0], L.pitch[0], L.step[0], h);
    const sy = first(box[1] - e[1]!, L.origin[1], L.pitch[1], L.step[1], h);
    const cols = need(box[2] + e[2]!, sx, L.origin[0], L.extra[0], L.pitch[0]);
    const rows = need(box[3] + e[3]!, sy, L.origin[1], L.extra[1], L.pitch[1]);
    return { sx, sy, cols, rows, area: cols * L.pitch[0] * rows * L.pitch[1] };
  };
  const steps = start(0);
  const halves = L.diagonal ? start(0.5) : null;
  let { sx, sy, cols, rows } = halves && halves.area < steps.area - 1e-6 ? halves : steps;
  const mod = (v: number, n: number) => ((v % n) + n) % n;
  const get = () => {
    // What a window holds depends only on where it starts within the repeat.
    const key = `${cols}x${rows}@${mod(sx, C)},${mod(sy, R)}`;
    let q = cache.get(key);
    if (!q) cache.set(key, (q = windowAt(base, cols, rows, [sx, sy])));
    return q;
  };
  let quilt = get();
  for (let i = 0; i < 50; i++) {
    const origin: Pt = [sx * L.pitch[0], sy * L.pitch[1]];
    const [gx0, gy0, gx1, gy1] = generateFor(quilt).center;
    // Layouts whose size isn't in step with their columns get more until they reach.
    const grow = [
      false,
      false,
      gx1 - e[2]! < box[2] - origin[0] - 1e-6,
      gy1 - e[3]! < box[3] - origin[1] - 1e-6,
    ];
    const poly =
      exact || whole
        ? polygonOf(outline({ ...shape, center: sub(shape.center, origin) }, customs))
        : [];
    if (whole)
      for (const s of generateFor(quilt).slots) {
        const p = spacePolygon(s);
        if (!p) continue;
        const xs = p.map((q) => q[0]);
        const ys = p.map((q) => q[1]);
        const past = [
          Math.min(...xs) < gx0 - 1e-6,
          Math.min(...ys) < gy0 - 1e-6,
          Math.max(...xs) > gx1 + 1e-6,
          Math.max(...ys) > gy1 + 1e-6,
        ];
        // Touching, not just meeting at a corner or along a side.
        if (!past.some(Boolean) || insideShare(p, poly) < 1e-4) continue;
        past.forEach((b, i) => b && (grow[i] = true));
      }
    if (exact) {
      for (const s of edgePieces(quilt, L) ?? []) {
        const p = polygonOf(s.outline);
        if (insideShare(p, poly) < 1e-4) continue;
        const xs = p.map((q) => q[0]);
        const ys = p.map((q) => q[1]);
        if (Math.min(...xs) < gx0 + 1e-6) grow[0] = true;
        if (Math.min(...ys) < gy0 + 1e-6) grow[1] = true;
        if (Math.max(...xs) > gx1 - 1e-6) grow[2] = true;
        if (Math.max(...ys) > gy1 - 1e-6) grow[3] = true;
      }
    }
    if (!grow.some(Boolean)) break;
    if (grow[0]) [sx, cols] = [sx - L.step[0], cols + L.step[0]];
    if (grow[1]) [sy, rows] = [sy - L.step[1], rows + L.step[1]];
    if (grow[2]) cols += by;
    if (grow[3]) rows += by;
    quilt = get();
  }
  const origin: Pt = [sx * L.pitch[0], sy * L.pitch[1]];
  return { quilt, shape: { ...shape, center: sub(shape.center, origin) }, origin };
}

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];

/** Where a new shape starts: the middle of the base quilt. */
export function middleOf(q: Quilt): Pt {
  const [x0, y0, x1, y1] = generateFor(q).center;
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

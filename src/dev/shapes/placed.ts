// Designs C and D (owner, 2026-12-18): the layout slides under the shape and grows wherever the
// shape reaches past it, so there is always quilt under the shape. Block size and shape size are
// picked separately.
import { produce } from 'immer';
import type { Pt } from '@/model/geometry/path';
import { generateFor } from '@/model/layout/slots';
import type { Quilt } from '@/model/schema/quilt';
import { canGrow, growTo } from './grow';
import { measure, outline, type CustomShape, type QuiltShape } from './shape';

type L = { style: string; block?: number | [number, number]; width?: number; height?: number };

/** The layout's block size (width), or null when it has none (strip quilts). */
export function blockSizeOf(q: Quilt): number | null {
  const l = q.layout as L;
  if (Array.isArray(l.block)) return l.block[0];
  if (typeof l.block === 'number') return l.block;
  if (typeof l.width === 'number') return l.width;
  return null;
}

/** The quilt with its blocks at `size` (proportions kept) and no borders of its own. */
export function shapedBase(q: Quilt, size: number | null): Quilt {
  const now = blockSizeOf(q);
  return produce(q, (d) => {
    d.borders = [];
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
 * The quilt grown to lie under the shape. The shape's middle is moved by whole copies of the
 * base quilt (new spaces repeat it, so nothing seen moves) until the shape's box starts inside the
 * first copy; then rows and columns are added to reach its far side.
 */
export function placed(
  base: Quilt,
  shape: QuiltShape,
  customs: readonly CustomShape[],
  cache: Map<string, Quilt>,
): { quilt: Quilt; shape: QuiltShape } {
  const g0 = generateFor(base);
  const [x0, y0, x1, y1] = g0.center;
  const [w0, h0] = [x1 - x0, y1 - y0];
  if (!canGrow(base) || w0 <= 0 || h0 <= 0) return { quilt: base, shape };
  const box = measure(outline(shape, customs)).box;
  const L0 = base.layout as unknown as { cols: number; rows: number };
  // A block's room past the shape on every side, so the layout's own edge (setting triangles,
  // edge sashing) never shows inside it.
  const [mx, my] = [w0 / L0.cols, h0 / L0.rows];
  const kx = Math.floor((box[0] - mx - x0) / w0);
  const ky = Math.floor((box[1] - my - y0) / h0);
  const center: Pt = [shape.center[0] - kx * w0, shape.center[1] - ky * h0];
  const [fx, fy] = [box[2] - kx * w0 + mx, box[3] - ky * h0 + my];
  // A first guess from the base's width per column; layouts whose width isn't in step with their
  // columns (on point: setting triangles) get more until their blocks reach past the shape.
  let cols = Math.max(L0.cols, Math.ceil((L0.cols * (fx - x0)) / w0));
  let rows = Math.max(L0.rows, Math.ceil((L0.rows * (fy - y0)) / h0));
  const get = () => {
    const key = `${cols}x${rows}`;
    let q = cache.get(key);
    if (!q) cache.set(key, (q = growTo(base, cols, rows)));
    return q;
  };
  let quilt = get();
  for (let i = 0; i < 200; i++) {
    const [, , gx1, gy1] = generateFor(quilt).center;
    if (gx1 >= fx - 1e-6 && gy1 >= fy - 1e-6) break;
    if (gx1 < fx - 1e-6) cols += Math.max(1, Math.ceil(((fx - gx1) / w0) * L0.cols));
    if (gy1 < fy - 1e-6) rows += Math.max(1, Math.ceil(((fy - gy1) / h0) * L0.rows));
    quilt = get();
  }
  return { quilt, shape: { ...shape, center } };
}

/** Where a new shape starts: the middle of the base quilt. */
export function middleOf(q: Quilt): Pt {
  const [x0, y0, x1, y1] = generateFor(q).center;
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

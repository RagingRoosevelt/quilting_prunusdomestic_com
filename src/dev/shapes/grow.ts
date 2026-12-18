// Design C: the shape sets the quilt's size. A layout with columns and rows grows until it covers
// the shape's box; new spaces repeat the design (each takes the block of the space it falls on
// when the original quilt is laid edge to edge).
import { produce } from 'immer';
import type { Pt } from '@/model/geometry/path';
import { generateFor, type Slot } from '@/model/layout/slots';
import type { Quilt } from '@/model/schema/quilt';

const mid = (s: Slot): Pt => {
  const t = s.transform;
  return [t[0] * 0.5 + t[2] * 0.5 + t[4], t[1] * 0.5 + t[3] * 0.5 + t[5]];
};

/** Whether the layout has columns and rows to grow. */
export const canGrow = (q: Quilt) =>
  typeof (q.layout as { cols?: unknown }).cols === 'number' &&
  typeof (q.layout as { rows?: unknown }).rows === 'number';

/** The quilt grown to cover `width` × `height` (never shrunk), and its new middle. */
export function grow(q: Quilt, width: number, height: number): { quilt: Quilt; middle: Pt } {
  const g0 = generateFor(q);
  const [x0, y0, x1, y1] = g0.center;
  if (!canGrow(q)) return { quilt: q, middle: [(x0 + x1) / 2, (y0 + y1) / 2] };
  const L = q.layout as { cols: number; rows: number };
  const cols = Math.max(L.cols, Math.ceil((L.cols * width) / (x1 - x0)));
  const rows = Math.max(L.rows, Math.ceil((L.rows * height) / (y1 - y0)));
  const out = growTo(q, cols, rows);
  const c = generateFor(out).center;
  return { quilt: out, middle: [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2] };
}

/** The quilt with `cols` × `rows` spaces, new ones repeating the design. */
export function growTo(q: Quilt, cols: number, rows: number): Quilt {
  const g0 = generateFor(q);
  const [x0, y0, x1, y1] = g0.center;
  const [w0, h0] = [x1 - x0, y1 - y0];
  const old = g0.slots.filter((s) => q.layers[0].slots[s.id]);
  const out = produce(q, (d) => {
    Object.assign(d.layout, { cols, rows });
    const g1 = generateFor(d);
    for (const s of g1.slots) {
      if (d.layers[0].slots[s.id] || s.kind !== 'block') continue;
      const p = mid(s);
      const w: Pt = [x0 + ((((p[0] - x0) % w0) + w0) % w0), y0 + ((((p[1] - y0) % h0) + h0) % h0)];
      let best: Slot | null = null;
      let bd = Infinity;
      for (const o of old) {
        if (o.kind !== s.kind || o.shape !== s.shape) continue;
        const m = mid(o);
        const e = Math.hypot(m[0] - w[0], m[1] - w[1]);
        if (e < bd) [best, bd] = [o, e];
      }
      if (best) d.layers[0].slots[s.id] = { ...q.layers[0].slots[best.id]! };
    }
  });
  return out;
}

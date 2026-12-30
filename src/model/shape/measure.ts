// Measuring a quilt shape's outline (spec 055): its box, area and length round (binding).
import { dist, flattenLoop, pathToSegs, signedArea, type Pt } from '../geometry/path';
import type { PathCommand } from '../schema/shared';

/** The outline as a polygon (arcs and curves flattened to within `tol`). */
export function polygonOf(path: readonly PathCommand[], tol = 0.01): Pt[] {
  return flattenLoop(pathToSegs(path, [1, 1]), tol);
}

export interface Measures {
  box: [number, number, number, number];
  width: number;
  height: number;
  area: number;
  /** Length round (binding). */
  around: number;
  /** Has arcs or curves (binding cut on the bias). */
  curved: boolean;
}

/** Width and height of the outline's box, its area and its length round. */
export function measure(path: readonly PathCommand[]): Measures {
  // Fine enough that a 100 in circle's length round is within a thousandth of an inch.
  const poly = polygonOf(path, 1e-4);
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  let around = 0;
  poly.forEach((p, i) => (around += dist(p, poly[(i + 1) % poly.length]!)));
  const box: Measures['box'] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return {
    box,
    width: box[2] - box[0],
    height: box[3] - box[1],
    area: Math.abs(signedArea(poly)),
    around,
    curved: path.some((c) => c[0] === 'A' || c[0] === 'C'),
  };
}

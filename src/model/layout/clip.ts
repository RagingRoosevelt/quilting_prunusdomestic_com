// Trim a space's outline to the quilt rectangle, one side at a time. Straight outlines: polygon
// clipping. Curved outlines (clamshell, spool): segments cut where they cross, true arcs kept.
// Quilt shapes (spec 055): a space cut to any outline (`clipToOutline`), arcs kept.
import { intersect } from '../geometry/intersect';
import {
  arcGeom,
  dist,
  flattenLoop,
  pathToSegs,
  pointAt,
  pointInPolygon,
  signedArea,
  subSegment,
  type Pt,
  type Seg,
} from '../geometry/path';
import type { PathCommand } from '../schema/shared';
import type { Bounds } from './slots';

const EPS = 1e-9;

/** Where an outline lies relative to `r`: wholly inside, wholly outside, or crossing it. */
export function relation(poly: Pt[], [x0, y0, x1, y1]: Bounds): 'in' | 'out' | 'cross' {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const [a, b, c, d] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  if (a >= x0 - EPS && b >= y0 - EPS && c <= x1 + EPS && d <= y1 + EPS) return 'in';
  if (c <= x0 + EPS || a >= x1 - EPS || d <= y0 + EPS || b >= y1 - EPS) return 'out';
  return 'cross';
}

/** Clip a straight-edged polygon to the rectangle (Sutherland–Hodgman); [] when nothing's left. */
export function clipPolygon(poly: Pt[], [x0, y0, x1, y1]: Bounds): Pt[] {
  const edges: [(p: Pt) => number, (a: Pt, b: Pt) => Pt][] = [
    [(p) => p[0] - x0, (a, b) => at(a, b, (x0 - a[0]) / (b[0] - a[0]))],
    [(p) => x1 - p[0], (a, b) => at(a, b, (x1 - a[0]) / (b[0] - a[0]))],
    [(p) => p[1] - y0, (a, b) => at(a, b, (y0 - a[1]) / (b[1] - a[1]))],
    [(p) => y1 - p[1], (a, b) => at(a, b, (y1 - a[1]) / (b[1] - a[1]))],
  ];
  let out = poly;
  for (const [inside, cross] of edges) {
    const src = out;
    out = [];
    src.forEach((cur, i) => {
      const prev = src[(i + src.length - 1) % src.length]!;
      const [pc, pp] = [inside(cur) >= -EPS, inside(prev) >= -EPS];
      if (pc !== pp) out.push(cross(prev, cur));
      if (pc) out.push(cur);
    });
    if (!out.length) return [];
  }
  return out;
}

/** Keep the part of a convex polygon on `keep`'s side of the line through `a` and `b`. */
export function clipByLine(poly: Pt[], a: Pt, b: Pt, keep: Pt): Pt[] {
  const side = (p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const sign = Math.sign(side(keep));
  const out: Pt[] = [];
  poly.forEach((cur, i) => {
    const prev = poly[(i + poly.length - 1) % poly.length]!;
    const [sc, sp] = [side(cur) * sign, side(prev) * sign];
    if (sc >= -EPS !== sp >= -EPS) out.push(at(prev, cur, sp / (sp - sc)));
    if (sc >= -EPS) out.push(cur);
  });
  return out;
}

/** `poly` cut to a convex `window` (both straight-edged). */
export function clipConvex(poly: Pt[], window: Pt[]): Pt[] {
  const mid: Pt = [
    window.reduce((s, p) => s + p[0], 0) / window.length,
    window.reduce((s, p) => s + p[1], 0) / window.length,
  ];
  let out = poly;
  window.forEach((a, i) => {
    if (out.length) out = clipByLine(out, a, window[(i + 1) % window.length]!, mid);
  });
  return out;
}

const at = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

const isStraight = (path: PathCommand[]) => path.every((c) => c[0] !== 'A' && c[0] !== 'C');

export const toPath = (poly: Pt[]): PathCommand[] => [
  ['M', ...poly[0]!],
  ...poly.slice(1).map((p): PathCommand => ['L', ...p]),
  ['Z'],
];

/** `outline` trimmed to `r` (quilt units); null when nothing is left. */
export function clipOutline(outline: PathCommand[], r: Bounds): PathCommand[] | null {
  if (isStraight(outline)) {
    const pts = outline.flatMap((c): Pt[] => (c[0] === 'M' || c[0] === 'L' ? [[c[1], c[2]]] : []));
    const poly = clipPolygon(pts, r);
    return poly.length >= 3 ? toPath(poly) : null;
  }
  // Curved: cut every segment where it crosses each side in turn, keep the pieces inside, and close
  // the gaps along that side. A shape cut in two stays one outline, joined along the edge.
  let segs: Seg[] | null = pathToSegs(outline, [1, 1]);
  const [x0, y0, x1, y1] = r;
  const far = 4 * Math.max(x1 - x0, y1 - y0) + 1;
  const eps = 1e-9 * far;
  const sides: [Pt, Pt, (p: Pt) => boolean][] = [
    [[x0, y0], [0, 1], (p) => p[0] >= x0 - eps],
    [[x1, y0], [0, 1], (p) => p[0] <= x1 + eps],
    [[x0, y0], [1, 0], (p) => p[1] >= y0 - eps],
    [[x0, y1], [1, 0], (p) => p[1] <= y1 + eps],
  ];
  for (const [at, dir, inside] of sides) {
    segs = cutBy(segs, at, dir, inside, eps, far);
    if (!segs) return null;
  }
  if (Math.abs(signedArea(flattenLoop(segs, 1e-4 * far))) < 1e-9 * far * far) return null;
  return segsPath(segs);
}

/** Where `seg` crosses the line through `p` along the unit `u`: parameters strictly inside it.
 *  Lines and arcs exactly; curves by sampling (`intersect`) over `far` either way. */
function crossings(seg: Seg, p: Pt, u: Pt, eps: number, far: number): number[] {
  const f = (q: Pt) => u[0] * (q[1] - p[1]) - u[1] * (q[0] - p[0]);
  if (seg.kind === 'line') {
    const [fa, fb] = [f(seg.a), f(seg.b)];
    return (fa < -eps && fb > eps) || (fa > eps && fb < -eps) ? [fa / (fa - fb)] : [];
  }
  if (seg.kind === 'arc') {
    const g = arcGeom(seg.a, seg.b, seg.sweep);
    // f along the arc: C + r·sin(angle − φ).
    const C = f(g.center);
    const k = -C / g.r;
    if (Math.abs(k) >= 1) return [];
    const phi = Math.atan2(u[1], u[0]);
    const out: number[] = [];
    for (const base of [phi + Math.asin(k), phi + Math.PI - Math.asin(k)])
      for (let n = -2; n <= 2; n++) {
        const t = (base + 2 * Math.PI * n - g.start) / g.sweep;
        if (t > 1e-9 && t < 1 - 1e-9) out.push(t);
      }
    return out;
  }
  const edge = line([p[0] - u[0] * far, p[1] - u[1] * far], [p[0] + u[0] * far, p[1] + u[1] * far]);
  return intersect(seg, edge, eps)
    .map((h) => h.t1)
    .filter((t) => t > 1e-9 && t < 1 - 1e-9);
}

/** `segs` (a closed loop) cut by the line through `at` along `dir`: the parts `inside` kept, gaps
 *  closed along it. */
function cutBy(
  segs: Seg[],
  at: Pt,
  dir: Pt,
  inside: (p: Pt) => boolean,
  eps: number,
  far: number,
): Seg[] | null {
  const kept: Seg[] = [];
  for (const seg of segs) {
    const ts = crossings(seg, at, dir, eps, far).sort((a, b) => a - b);
    const ends = [0, ...ts, 1];
    for (let n = 0; n + 1 < ends.length; n++) {
      const part = subSegment(seg, ends[n]!, ends[n + 1]!);
      if (inside(pointAt(part, 0.5))) kept.push(part);
    }
  }
  const out: Seg[] = [];
  for (const seg of kept) {
    const last = out[out.length - 1];
    if (last && dist(last.b, seg.a) > eps) out.push(line(last.b, seg.a));
    out.push(seg);
  }
  if (!out.length) return null;
  const [first, end] = [out[0]!, out[out.length - 1]!];
  if (dist(end.b, first.a) > eps) out.push(line(end.b, first.a));
  return out;
}

const segsPath = (segs: Seg[]): PathCommand[] => {
  const path: PathCommand[] = [['M', ...segs[0]!.a]];
  for (const g of segs) {
    if (g.kind === 'line') path.push(['L', ...g.b]);
    else if (g.kind === 'arc') path.push(['A', ...g.b, g.sweep]);
    else path.push(['C', ...g.c1, ...g.c2, ...g.b]);
  }
  path.push(['Z']);
  return path;
};

const line = (a: Pt, b: Pt): Seg => ({ kind: 'line', a, b });

/**
 * A cut loop without the zero-width spurs `cutBy` leaves where it closes a gap along a line the
 * outline already ran on (a slit through a space: out along the cut and straight back), which
 * would stroke a line into the slit. Straight runs only: a line doubling back on the one before.
 */
function dropSpurs(segs: Seg[], eps: number): Seg[] {
  let out = segs.filter((g) => g.kind !== 'line' || dist(g.a, g.b) > eps);
  for (let again = true; again && out.length > 2;) {
    again = false;
    for (let i = 0; i < out.length; i++) {
      const [g, h] = [out[i]!, out[(i + 1) % out.length]!];
      if (g.kind !== 'line' || h.kind !== 'line') continue;
      const [ux, uy] = [g.b[0] - g.a[0], g.b[1] - g.a[1]];
      const [vx, vy] = [h.b[0] - h.a[0], h.b[1] - h.a[1]];
      const cross = ux * vy - uy * vx;
      if (ux * vx + uy * vy >= 0 || Math.abs(cross) > eps * Math.hypot(ux, uy, vx, vy)) continue;
      // g then h back along it: one line from g's start to h's end, or none if they cancel.
      const merged = line(g.a, h.b);
      const keep = dist(g.a, h.b) > eps ? [merged] : [];
      out =
        i + 1 < out.length
          ? [...out.slice(0, i), ...keep, ...out.slice(i + 2)]
          : [...keep, ...out.slice(1, i)];
      again = true;
      break;
    }
  }
  return out;
}

// --- Cutting spaces to a quilt shape (spec 055) ---

type Box = [number, number, number, number];
const boxOf = (pts: readonly Pt[]): Box => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

/** Whether a polygon is convex (every turn the same way). */
export function isConvex(poly: readonly Pt[]): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const [a, b, c] = [poly[i]!, poly[(i + 1) % poly.length]!, poly[(i + 2) % poly.length]!];
    const k = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(k) < 1e-12) continue;
    if (sign && Math.sign(k) !== sign) return false;
    sign = Math.sign(k);
  }
  return true;
}

/** A quilt shape's outline made ready for cutting many spaces to it. */
export interface Cutter {
  outline: PathCommand[];
  segs: Seg[];
  /** Flattened (inscribed: inside it is inside the outline). */
  poly: Pt[];
  box: Box;
  convex: boolean;
  /** The outline's size, for tolerances. */
  scale: number;
}

export function cutter(outline: PathCommand[]): Cutter {
  const segs = pathToSegs(outline, [1, 1]);
  const rough = flattenLoop(segs, 1e-2);
  const [x0, y0, x1, y1] = boxOf(rough);
  const scale = Math.max(x1 - x0, y1 - y0) || 1;
  const poly = flattenLoop(segs, 1e-4 * scale);
  return { outline, segs, poly, box: boxOf(poly), convex: isConvex(poly), scale };
}

const straightPoints = (path: PathCommand[]): Pt[] =>
  path.flatMap((c): Pt[] => (c[0] === 'M' || c[0] === 'L' ? [[c[1], c[2]]] : []));

/**
 * A space cut to the shape: `'whole'` when it lies inside, null when they don't really overlap
 * (less than a millionth of the space), else the part inside (arcs kept). Convex straight spaces
 * (squares, triangles, diamonds, hexagons, sashing) are exact: the shape cut by each of the
 * space's sides. Other spaces are cut flattened when the shape is convex, and kept whole where
 * they meet a concave shape (drawing clips them to the finished outline).
 */
export function clipToOutline(space: PathCommand[], c: Cutter): PathCommand[] | 'whole' | null {
  const straight = isStraight(space);
  const pts = straight
    ? straightPoints(space)
    : flattenLoop(pathToSegs(space, [1, 1]), 1e-4 * c.scale);
  if (pts.length < 3) return null;
  const [a0, b0, a1, b1] = boxOf(pts);
  const [x0, y0, x1, y1] = c.box;
  const eps = 1e-9 * c.scale;
  if (a1 <= x0 + eps || a0 >= x1 - eps || b1 <= y0 + eps || b0 >= y1 - eps) return null;
  const area = Math.abs(signedArea(pts));
  if (area < 1e-12 * c.scale * c.scale) return null;
  // Every corner inside a convex shape: the space is inside.
  if (straight && c.convex && pts.every((p) => pointInPolygon(p, c.poly))) return 'whole';
  if (straight && isConvex(pts)) {
    const mid: Pt = [
      pts.reduce((s, p) => s + p[0], 0) / pts.length,
      pts.reduce((s, p) => s + p[1], 0) / pts.length,
    ];
    const far = 4 * c.scale + Math.max(a1 - a0, b1 - b0);
    let segs: Seg[] | null = c.segs;
    for (let i = 0; i < pts.length && segs; i++) {
      const [p, q] = [pts[i]!, pts[(i + 1) % pts.length]!];
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < 1e-12) continue;
      const [ux, uy] = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
      const side = (r: Pt) => ux * (r[1] - p[1]) - uy * (r[0] - p[0]);
      const keep = Math.sign(side(mid));
      segs = cutBy(segs, p, [ux, uy], (r) => side(r) * keep >= -eps, eps, far);
    }
    if (!segs) return null;
    const part = Math.abs(signedArea(flattenLoop(segs, 1e-4 * c.scale)));
    if (part < 1e-6 * area) return null;
    if (part > area * (1 - 1e-6)) return 'whole';
    return segsPath(dropSpurs(segs, eps));
  }
  if (c.convex) {
    const part = clipConvex(pts, c.poly);
    if (part.length < 3) return null;
    const pa = Math.abs(signedArea(part));
    if (pa < 1e-6 * area) return null;
    return pa > area * (1 - 1e-6) ? 'whole' : toPath(part);
  }
  // Both concave: whole wherever they meet.
  const meets =
    pts.some((p) => pointInPolygon(p, c.poly)) || c.poly.some((p) => pointInPolygon(p, pts));
  return meets ? 'whole' : null;
}

// Quilt shapes prototype (spec 055, owner 2026-12-18): a shape over a quilt cuts it. Built-ins
// (circle, 45° and 60° diamonds, regular and irregular polygons of 3 to 12 sides) and custom shapes
// drawn in the vector editor. Framework-free; outlines are PathCommand[] in quilt units.
import {
  arcGeom,
  dist,
  flattenLoop,
  pathToSegs,
  pointInPolygon,
  signedArea,
  type Pt,
} from '@/model/geometry/path';
import type { PathCommand } from '@/model/schema/shared';
import type { Slot } from '@/model/layout/slots';

export type ShapeKind = 'circle' | 'diamond45' | 'diamond60' | 'regular' | 'irregular' | 'custom';

export const SHAPE_KINDS: { kind: ShapeKind; label: string }[] = [
  { kind: 'circle', label: 'Circle' },
  { kind: 'diamond45', label: '45° diamond' },
  { kind: 'diamond60', label: '60° diamond' },
  { kind: 'regular', label: 'Regular polygon' },
  { kind: 'irregular', label: 'Irregular polygon' },
  { kind: 'custom', label: 'Custom' },
];

export const POLYGON_NAMES: Record<number, string> = {
  3: 'Triangle',
  4: 'Square',
  5: 'Pentagon',
  6: 'Hexagon',
  7: 'Heptagon',
  8: 'Octagon',
  9: 'Nonagon',
  10: 'Decagon',
  11: 'Hendecagon',
  12: 'Dodecagon',
};

/** A custom shape: a closed path (lines, arcs, Béziers) centered on 0, 0, its larger side 1. */
export interface CustomShape {
  id: string;
  name: string;
  path: PathCommand[];
  /** Its size when drawn (project units), offered as the starting size. */
  drawn: number;
}

export interface QuiltShape {
  kind: ShapeKind;
  /** Polygons: 3 to 12. */
  sides: number;
  /** Across, in quilt units: a circle's diameter, a polygon's circle through its corners, a
   *  diamond's long diagonal, a custom shape's larger side. */
  size: number;
  /** Degrees, clockwise on screen. */
  turn: number;
  /** Where its middle sits, quilt units. */
  center: Pt;
  /** Irregular: corners in unit space (a regular polygon's corners sit on radius 0.5). */
  corners?: Pt[] | undefined;
  /** Custom: the shape's id. */
  custom?: string | undefined;
}

const RAD = Math.PI / 180;

/** Corners of a regular n-gon on radius 0.5, one pointing up. */
export function regularCorners(n: number): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (-90 + (i * 360) / n) * RAD;
    return [0.5 * Math.cos(a), 0.5 * Math.sin(a)] as Pt;
  });
}

/** A diamond (rhombus) with acute angle `deg`, long diagonal 1, upright. */
export function diamondCorners(deg: number): Pt[] {
  const b = 0.5 * Math.tan((deg / 2) * RAD);
  return [
    [0, -0.5],
    [b, 0],
    [0, 0.5],
    [-b, 0],
  ];
}

/** Unit space → quilt units: scaled by `size`, turned, moved to `center`. */
export function toQuilt(s: QuiltShape, p: Pt): Pt {
  const [c, n] = [Math.cos(s.turn * RAD), Math.sin(s.turn * RAD)];
  const [x, y] = [p[0] * s.size, p[1] * s.size];
  return [s.center[0] + x * c - y * n, s.center[1] + x * n + y * c];
}
/** Quilt units → unit space (the inverse of `toQuilt`). */
export function toUnit(s: QuiltShape, p: Pt): Pt {
  const [c, n] = [Math.cos(s.turn * RAD), Math.sin(s.turn * RAD)];
  const [x, y] = [p[0] - s.center[0], p[1] - s.center[1]];
  return [(x * c + y * n) / s.size, (-x * n + y * c) / s.size];
}

/** The corners of a straight-sided shape in unit space; null for a circle or custom shape. */
export function unitCorners(s: QuiltShape): Pt[] | null {
  switch (s.kind) {
    case 'diamond45':
      return diamondCorners(45);
    case 'diamond60':
      return diamondCorners(60);
    case 'regular':
      return regularCorners(s.sides);
    case 'irregular':
      return s.corners && s.corners.length >= 3 ? s.corners : regularCorners(s.sides);
    default:
      return null;
  }
}

/** The shape's outline in quilt units. */
export function outline(s: QuiltShape, customs: readonly CustomShape[] = []): PathCommand[] {
  if (s.kind === 'circle') {
    const [a, b] = [toQuilt(s, [0.5, 0]), toQuilt(s, [-0.5, 0])];
    return [['M', ...a], ['A', ...b, 180], ['A', ...a, 180], ['Z']];
  }
  if (s.kind === 'custom') {
    const c = customs.find((x) => x.id === s.custom);
    if (!c) return outline({ ...s, kind: 'circle' });
    return c.path.map((cmd): PathCommand => {
      const q = (x: number, y: number) => toQuilt(s, [x, y]);
      if (cmd[0] === 'M' || cmd[0] === 'L') return [cmd[0], ...q(cmd[1], cmd[2])];
      if (cmd[0] === 'A') return ['A', ...q(cmd[1], cmd[2]), cmd[3]];
      if (cmd[0] === 'C')
        return ['C', ...q(cmd[1], cmd[2]), ...q(cmd[3], cmd[4]), ...q(cmd[5], cmd[6])];
      return cmd;
    });
  }
  const pts = unitCorners(s)!.map((p) => toQuilt(s, p));
  return [['M', ...pts[0]!], ...pts.slice(1).map((p): PathCommand => ['L', ...p]), ['Z']];
}

/** The outline as a polygon (arcs and curves flattened), quilt units. */
export function polygonOf(path: readonly PathCommand[], tol = 0.05): Pt[] {
  return flattenLoop(pathToSegs(path, [1, 1]), tol);
}

/** Width and height of the outline's box, its area and its length round (binding). */
export function measure(path: readonly PathCommand[]) {
  const poly = polygonOf(path, 0.01);
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  let around = 0;
  poly.forEach((p, i) => (around += dist(p, poly[(i + 1) % poly.length]!)));
  return {
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const,
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    area: Math.abs(signedArea(poly)),
    around,
  };
}

/** How much of a space lies inside the shape (0 to 1), by sampling an 8 × 8 grid over it. */
export function insideShare(space: Pt[], shape: Pt[]): number {
  const xs = space.map((p) => p[0]);
  const ys = space.map((p) => p[1]);
  const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  let all = 0;
  let inside = 0;
  const N = 8;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const p: Pt = [x0 + ((i + 0.5) / N) * (x1 - x0), y0 + ((j + 0.5) / N) * (y1 - y0)];
      if (!pointInPolygon(p, space)) continue;
      all++;
      if (pointInPolygon(p, shape)) inside++;
    }
  return all ? inside / all : 0;
}

export interface SpaceCut {
  slot: Slot;
  poly: Pt[];
  share: number;
}

/** Every block space with how much of it the shape keeps. */
export function cuts(slots: readonly Slot[], shape: Pt[]): SpaceCut[] {
  return slots.map((slot) => {
    const poly = polygonOf(slot.outline);
    return { slot, poly, share: insideShare(poly, shape) };
  });
}

/** Whole, cut and cut-away counts of block spaces (not sashing or borders). */
export function counts(list: readonly SpaceCut[]) {
  const blocks = list.filter((c) => c.slot.kind === 'block');
  return {
    whole: blocks.filter((c) => c.share > 0.999).length,
    cut: blocks.filter((c) => c.share > 0.001 && c.share <= 0.999).length,
    away: blocks.filter((c) => c.share <= 0.001).length,
  };
}

/** Corners of every space (snap targets for the shape's middle and corners). */
export function gridPoints(list: readonly SpaceCut[]): Pt[] {
  const seen = new Map<string, Pt>();
  for (const c of list)
    for (const cmd of c.slot.outline)
      if (cmd[0] === 'M' || cmd[0] === 'L' || cmd[0] === 'A') {
        const p: Pt = [cmd[1], cmd[2]];
        seen.set(`${p[0].toFixed(3)},${p[1].toFixed(3)}`, p);
      }
  // Space middles too, so a shape can center on a block.
  for (const c of list) {
    if (c.slot.kind !== 'block') continue;
    const t = c.slot.transform;
    const p: Pt = [t[0] * 0.5 + t[2] * 0.5 + t[4], t[1] * 0.5 + t[3] * 0.5 + t[5]];
    seen.set(`${p[0].toFixed(3)},${p[1].toFixed(3)}`, p);
  }
  return [...seen.values()];
}

/** The nearest of `pts` to `p` within `reach`, or `p`. */
export function snapTo(p: Pt, pts: readonly Pt[], reach: number): Pt {
  let best = p;
  let d = reach;
  for (const q of pts) {
    const e = dist(p, q);
    if (e < d) [best, d] = [q, e];
  }
  return best;
}

/** The typical block size (median of block spaces' sides). */
export function blockStep(list: readonly SpaceCut[]): number {
  const s = list
    .filter((c) => c.slot.kind === 'block')
    .map((c) => Math.min(...c.slot.size))
    .sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 1;
}

/** An irregular polygon's sides: lengths (unit space × size = quilt units) and inside angles. */
export function sidesTable(corners: readonly Pt[], size: number) {
  const n = corners.length;
  const ccw = signedArea(corners as Pt[]) > 0;
  return corners.map((p, i) => {
    const prev = corners[(i + n - 1) % n]!;
    const next = corners[(i + 1) % n]!;
    const a1 = Math.atan2(prev[1] - p[1], prev[0] - p[0]);
    const a2 = Math.atan2(next[1] - p[1], next[0] - p[0]);
    let ang = ((a2 - a1) / RAD + 360) % 360;
    if (!ccw) ang = 360 - ang;
    return { length: dist(p, next) * size, angle: ang };
  });
}

/** Corner `i + 1` moved along side `i` so the side is `length` long (quilt units). */
export function setSideLength(corners: readonly Pt[], i: number, length: number, size: number) {
  const n = corners.length;
  const a = corners[i]!;
  const b = corners[(i + 1) % n]!;
  const d = dist(a, b) || 1;
  const k = length / size / d;
  const out = corners.slice();
  out[(i + 1) % n] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  return out;
}

/** Corner `i + 1` turned about corner `i` so the inside angle at `i` is `angle` degrees. */
export function setCornerAngle(corners: readonly Pt[], i: number, angle: number) {
  const n = corners.length;
  const now = sidesTable(corners, 1)[i]!.angle;
  const ccw = signedArea(corners as Pt[]) > 0;
  const turn = (ccw ? angle - now : now - angle) * RAD;
  const a = corners[i]!;
  const b = corners[(i + 1) % n]!;
  const [x, y] = [b[0] - a[0], b[1] - a[1]];
  const out = corners.slice();
  out[(i + 1) % n] = [
    a[0] + x * Math.cos(turn) - y * Math.sin(turn),
    a[1] + x * Math.sin(turn) + y * Math.cos(turn),
  ];
  return out;
}

/** An arc's sweep (degrees) from `a` to `b` bulging through `m` (the pointer). */
export function sweepThrough(a: Pt, b: Pt, m: Pt): number {
  const c = dist(a, b);
  if (c < 1e-9) return 90;
  const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const s = dist(m, mid);
  const deg = Math.min(359, Math.max(1, (4 * Math.atan((2 * s) / c)) / RAD));
  const midOf = (sw: number) => {
    const g = arcGeom(a, b, sw);
    const t = g.start + g.sweep / 2;
    return [g.center[0] + g.r * Math.cos(t), g.center[1] + g.r * Math.sin(t)] as Pt;
  };
  return dist(midOf(deg), m) <= dist(midOf(-deg), m) ? deg : -deg;
}

/** A custom path made to fit: centered on 0, 0 with its larger side 1. */
export function normalize(path: readonly PathCommand[]): { path: PathCommand[]; drawn: number } {
  const m = measure(path);
  const [x0, y0, x1, y1] = m.box;
  const k = Math.max(m.width, m.height) || 1;
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const f = (x: number, y: number): [number, number] => [(x - cx) / k, (y - cy) / k];
  return {
    drawn: k,
    path: path.map((cmd): PathCommand => {
      if (cmd[0] === 'M' || cmd[0] === 'L') return [cmd[0], ...f(cmd[1], cmd[2])];
      if (cmd[0] === 'A') return ['A', ...f(cmd[1], cmd[2]), cmd[3]];
      if (cmd[0] === 'C')
        return ['C', ...f(cmd[1], cmd[2]), ...f(cmd[3], cmd[4]), ...f(cmd[5], cmd[6])];
      return cmd;
    }),
  };
}

// --- The project's custom shapes (prototype: kept in this browser) ---

const KEY = 'rrq.dev.shapes';
export function loadCustoms(): CustomShape[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as CustomShape[]) : [];
  } catch {
    return [];
  }
}
export function saveCustoms(list: readonly CustomShape[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or off: the shapes last until reload */
  }
}

/** A starting shape for a quilt: a circle in its middle, 80% of its narrower side. */
export function startShape(bounds: readonly [number, number, number, number]): QuiltShape {
  const [x0, y0, x1, y1] = bounds;
  return {
    kind: 'circle',
    sides: 6,
    size: Math.round(0.8 * Math.min(x1 - x0, y1 - y0)),
    turn: 0,
    center: [(x0 + x1) / 2, (y0 + y1) / 2],
  };
}

/** "On block lines": the size in whole blocks and the middle on the nearest block corner or middle. */
export function snapShape(s: QuiltShape, list: readonly SpaceCut[]): QuiltShape {
  const step = blockStep(list);
  const grid = gridPoints(list);
  return {
    ...s,
    size: Math.max(step, Math.round(s.size / step) * step),
    center: snapTo(s.center, grid, Infinity),
  };
}

// --- Borders for straight-edged shapes (owner, 2026-12-18) ---

export interface ShapeBorder {
  /** Finished width, quilt units. */
  width: number;
  color: string;
}

/** Whether the outline is all straight sides (borders follow those only). */
export const isStraight = (path: readonly PathCommand[]) =>
  path.every((c) => c[0] === 'M' || c[0] === 'L' || c[0] === 'Z');

/** A straight outline's corners (no repeated closing point). */
export function cornersOf(path: readonly PathCommand[]): Pt[] {
  const pts: Pt[] = [];
  for (const c of path) if (c[0] === 'M' || c[0] === 'L') pts.push([c[1], c[2]]);
  const [f, l] = [pts[0], pts[pts.length - 1]];
  if (f && l && pts.length > 1 && Math.hypot(f[0] - l[0], f[1] - l[1]) < 1e-9) pts.pop();
  return pts;
}

/**
 * The polygon moved in by `d` on every side, corners mitred; null when a side would turn
 * inside out (the border is wider than the shape allows).
 */
export function inset(poly: readonly Pt[], d: number): Pt[] | null {
  const n = poly.length;
  let a = 0;
  for (let i = 0; i < n; i++) {
    const [p, q] = [poly[i]!, poly[(i + 1) % n]!];
    a += p[0] * q[1] - q[0] * p[1];
  }
  const s = Math.sign(a);
  // Each side moved in: a point on it and its direction.
  const sides = poly.map((p, i) => {
    const q = poly[(i + 1) % n]!;
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const l = Math.hypot(dx, dy) || 1;
    const m: Pt = [(s * -dy) / l, (s * dx) / l];
    return { p: [p[0] + m[0] * d, p[1] + m[1] * d] as Pt, v: [dx, dy] as Pt };
  });
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const A = sides[(i - 1 + n) % n]!;
    const B = sides[i]!;
    const den = A.v[0] * B.v[1] - A.v[1] * B.v[0];
    if (Math.abs(den) < 1e-12) {
      out.push(B.p);
      continue;
    }
    const t = ((B.p[0] - A.p[0]) * B.v[1] - (B.p[1] - A.p[1]) * B.v[0]) / den;
    out.push([A.p[0] + A.v[0] * t, A.p[1] + A.v[1] * t]);
  }
  // A side that now runs backwards: too wide.
  for (let i = 0; i < n; i++) {
    const [p, q] = [out[i]!, out[(i + 1) % n]!];
    const v = sides[i]!.v;
    if ((q[0] - p[0]) * v[0] + (q[1] - p[1]) * v[1] <= 0) return null;
  }
  return out;
}

/** Each border's outer and inner edge, outside in; null once one doesn't fit. */
export function borderRings(outer: readonly Pt[], borders: readonly ShapeBorder[]) {
  const rings: { outer: Pt[]; inner: Pt[]; border: ShapeBorder }[] = [];
  let at = outer.slice();
  let d = 0;
  for (const b of borders) {
    d += b.width;
    const inner = inset(outer, d);
    if (!inner) return null;
    rings.push({ outer: at, inner, border: b });
    at = inner;
  }
  return rings;
}

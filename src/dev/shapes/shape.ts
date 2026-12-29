// Quilt shapes prototype (spec 055, owner 2026-12-18): a shape over a quilt cuts it. Built-ins
// (circle, 45° and 60° diamonds, regular and irregular polygons of 3 to 12 sides, round and
// hexagonal tree skirts) and custom shapes drawn in the vector editor. Framework-free; outlines are PathCommand[] in quilt units.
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
import type { Units } from '@/model/schema/project';
import { SHAPE_OUTLINE } from '@/model/blocks/shape';

export type ShapeKind =
  | 'circle'
  | 'diamond45'
  | 'diamond60'
  | 'regular'
  | 'irregular'
  | 'treeSkirt'
  | 'hexSkirt'
  | 'custom';

export const SHAPE_KINDS: { kind: ShapeKind; label: string }[] = [
  { kind: 'circle', label: 'Circle' },
  { kind: 'diamond45', label: '45° diamond' },
  { kind: 'diamond60', label: '60° diamond' },
  { kind: 'regular', label: 'Regular polygon' },
  { kind: 'irregular', label: 'Irregular polygon' },
  { kind: 'treeSkirt', label: 'Round tree skirt' },
  { kind: 'hexSkirt', label: 'Hexagonal tree skirt' },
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
  /** Tree skirts: the hole's diameter and the slit's width, quilt units (`skirtCutout`). */
  hole?: number | undefined;
  slit?: number | undefined;
  /** Hexagonal tree skirt: standing on a side, not a point; the hexagon turns, the slit stays on
   *  the left (owner, 2026-12-29). */
  sideUp?: boolean | undefined;
}

// --- Tree skirts (owner, 2026-12-29) ---

/** Round and hexagonal tree skirts: the outside less a keyhole, a hole in the middle and a slit
 *  from it out to the left. */
export const isSkirt = (k: ShapeKind) => k === 'treeSkirt' || k === 'hexSkirt';

/** A tree skirt's keyhole in project units: a 5 in hole and a 1 in slit, or 12.5 cm and 2 cm
 *  (owner, 2026-12-29). A hexagonal hole is measured across its corners, as the shape is. */
export const skirtCutout = (units: Units) =>
  units === 'cm' ? { hole: 12.5, slit: 2 } : { hole: 5, slit: 1 };

/** The tree height slider: 3 to 15 ft, or 1 to 5 m in a metric project. */
export const treeHeights = (units: Units) =>
  units === 'cm'
    ? { min: 1, max: 5, step: 0.1, markers: 0.5, unit: 'm', start: 2 }
    : { min: 3, max: 15, step: 0.5, markers: 1, unit: 'ft', start: 6 };

/** A tree skirt's size across for a tree `height` tall (feet, or metres in a metric project):
 *  3.5 in per foot plus 17 in, to the nearest 6 in or 15 cm. */
export function skirtSize(height: number, units: Units): number {
  const ft = units === 'cm' ? height / 0.3048 : height;
  const inches = 3.5 * ft + 17;
  return units === 'cm' ? Math.round((inches * 2.54) / 15) * 15 : Math.round(inches / 6) * 6;
}

/** A tree skirt's outline: one loop round the outside, in along the slit's lower edge, round the
 *  hole the other way and out along its upper edge. Round: a circle with a round hole; hexagonal:
 *  a hexagon with a hexagonal hole standing the same way, point or side up (owner, 2026-12-29).
 *  The slit stays on the left: a skirt doesn't turn, a hexagonal one only stands on a point or a
 *  side. */
/** A hexagonal skirt's hexagon on radius `rad` in unit space: point up, a side on the left; side
 *  up, a corner on the left (its tip cut off by the slit). */
function skirtHex(s: QuiltShape, rad: number): Pt[] {
  return regularCorners(6).map((p): Pt => {
    const t = s.sideUp ? turnPt(p, 30) : p;
    return [t[0] * rad * 2, t[1] * rad * 2];
  });
}

/** Borders on a hexagonal tree skirt go round its outside only (owner, 2026-12-29): the
 *  hexagon they grow from, quilt units; null for other shapes. */
export function skirtOutside(s: QuiltShape): Pt[] | null {
  return s.kind === 'hexSkirt' ? skirtHex(s, 0.5).map((p) => toQuilt(s, p)) : null;
}

/** A hexagonal tree skirt with borders `d` wide all round: the same keyhole in a hexagon grown by
 *  `d` on every side (a hexagon moved out, corners mitred, is the hexagon bigger). The slit runs
 *  out through the borders too. */
export const grownSkirt = (s: QuiltShape, d: number): QuiltShape => ({
  ...s,
  size: s.size + (2 * d) / Math.cos(Math.PI / 6),
});

function skirtPath(s: QuiltShape): PathCommand[] {
  const R = 0.5;
  const hexagonal = s.kind === 'hexSkirt';
  // Across the corners for a hexagon, as the shape's size is; its sides are cos 30° in from them.
  const flat = hexagonal ? Math.cos(Math.PI / 6) : 1;
  // Kept inside the outline whatever the size: the hole well in, the slit narrower than the hole.
  const r = Math.min(Math.max((s.hole ?? 0) / 2 / s.size, 1e-3), 0.4 * R * flat);
  const w = Math.min((s.slit ?? 0) / 2 / s.size, 0.9 * r * flat);
  const q = (p: Pt) => toQuilt(s, p);
  if (!hexagonal) {
    const deg = (a: number) => a / RAD;
    const [x, d] = [-Math.sqrt(R * R - w * w), 180 - deg(Math.asin(w / R))];
    const [xh, dh] = [-Math.sqrt(r * r - w * w), 180 - deg(Math.asin(w / r))];
    // The outside clockwise on screen (negative sweeps), the hole back; each in two arcs by the
    // right.
    return [
      ['M', ...q([x, -w])],
      ['A', ...q([R, 0]), -d],
      ['A', ...q([x, w]), -d],
      ['L', ...q([xh, w])],
      ['A', ...q([r, 0]), dh],
      ['A', ...q([xh, -w]), dh],
      ['Z'],
    ];
  }
  const hex = (rad: number) => skirtHex(s, rad);
  // Where the slit's edge at `y` leaves a hexagon round 0, 0 on the left.
  const left = (c: Pt[], y: number): Pt => {
    let x = 0;
    c.forEach((a, i) => {
      const b = c[(i + 1) % c.length]!;
      if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1])
        x = Math.min(x, a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    });
    return [x, y];
  };
  // Its corners from the slit's upper edge round by the right to its lower edge (clockwise).
  const round = (c: Pt[], from: Pt, to: Pt) => {
    const [a1, a2] = [Math.atan2(from[1], from[0]), Math.atan2(to[1], to[0])];
    return c
      .map((p) => ({ p, a: Math.atan2(p[1], p[0]) }))
      .filter(({ a }) => a > a1 && a < a2)
      .sort((x, y) => x.a - y.a)
      .map(({ p }) => p);
  };
  const [outer, hole] = [hex(R), hex(r)];
  const [o1, o2, h1, h2] = [left(outer, -w), left(outer, w), left(hole, -w), left(hole, w)];
  const pts = [o1, ...round(outer, o1, o2), o2, h2, ...round(hole, h1, h2).reverse(), h1];
  return [['M', ...q(pts[0]!)], ...pts.slice(1).map((p): PathCommand => ['L', ...q(p)]), ['Z']];
}

const RAD = Math.PI / 180;
/** A point turned `deg` clockwise on screen about 0, 0. */
const turnPt = ([x, y]: Pt, deg: number): Pt => {
  const [c, n] = [Math.cos(deg * RAD), Math.sin(deg * RAD)];
  return [x * c - y * n, x * n + y * c];
};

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

/** The shape's other way up (owner, 2026-12-27: a Turn the shape button): diamonds long way up and
 *  down or across; regular polygons point up or side up (a turn of 180° / sides); a hexagonal tree
 *  skirt point up or side up with its slit kept on the left (2026-12-29); drawn shapes a quarter
 *  turn. `names` = [as drawn, the other way]; `turned` = which it is now; `other` = the shape
 *  switched. Null for a circle or a round tree skirt. */
export function otherWayUp(
  s: QuiltShape,
): { names: [string, string]; turned: boolean; other: QuiltShape } | null {
  const by = (turn: number, names: [string, string]) => {
    const turned = isTurned(s);
    return { names, turned, other: { ...s, turn: turned ? 0 : turn } };
  };
  switch (s.kind) {
    case 'circle':
    case 'treeSkirt':
      return null;
    case 'hexSkirt':
      return {
        names: ['Point up', 'Side up'],
        turned: !!s.sideUp,
        other: { ...s, sideUp: !s.sideUp },
      };
    case 'diamond45':
    case 'diamond60':
      return by(90, ['Long way up and down', 'Long way across']);
    case 'regular':
      return by(180 / s.sides, ['Point up', 'Side up']);
    default:
      return by(90, ['As drawn', 'Turned a quarter']);
  }
}
/** Whether the shape is turned from how it's drawn (not a whole turn). */
export const isTurned = (s: QuiltShape) => {
  const t = ((s.turn % 360) + 360) % 360;
  return t > 1e-6 && t < 360 - 1e-6;
};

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
  if (isSkirt(s.kind)) return skirtPath(s);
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

/** Whether a polygon is convex (every turn the same way). */
function convex(poly: readonly Pt[]): boolean {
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

/** `subject` (any simple polygon) clipped to the convex polygon `clip` (Sutherland–Hodgman). */
function clipTo(subject: readonly Pt[], clip: readonly Pt[]): Pt[] {
  const turn = Math.sign(signedArea(clip as Pt[])) || 1;
  let out = subject.slice();
  for (let i = 0; i < clip.length && out.length; i++) {
    const [a, b] = [clip[i]!, clip[(i + 1) % clip.length]!];
    // signedArea is turned for screen y down: inside is where the cross product has its opposite sign.
    const side = (p: Pt) => -turn * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const next: Pt[] = [];
    for (let j = 0; j < out.length; j++) {
      const [p, q] = [out[j]!, out[(j + 1) % out.length]!];
      const [sp, sq] = [side(p), side(q)];
      if (sp >= 0) next.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    out = next;
  }
  return out;
}

/**
 * The share of `space` inside `shape`: exact for convex spaces (every layout space but setting and
 * irregular pieces), else sampled on an 8 × 8 grid.
 */
export function insideShare(space: Pt[], shape: Pt[]): number {
  if (space.length >= 3 && convex(space)) {
    const all = Math.abs(signedArea(space));
    if (all < 1e-12) return 0;
    const part = clipTo(shape, space);
    return part.length < 3 ? 0 : Math.min(1, Math.abs(signedArea(part)) / all);
  }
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
    // The whole space: one trimmed by the layout's edge is as much inside as all of it is.
    const poly = spacePolygon(slot) ?? polygonOf(slot.outline);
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

const UNIT_OUTLINE: Partial<Record<string, Pt[]>> = {
  rect: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  ...SHAPE_OUTLINE,
};
const UNIT_MIDDLE: Partial<Record<string, Pt>> = { triangle: [0.5, 2 / 3] };
const mapUnit = (s: Slot, u: Pt): Pt => {
  const t = s.transform;
  return [t[0] * u[0] + t[2] * u[1] + t[4], t[1] * u[0] + t[3] * u[1] + t[5]];
};

/** A space's whole outline, even where the layout's edge trims it; null for setting and
 *  irregular pieces (their outline is all there is). */
export function spacePolygon(s: Slot): Pt[] | null {
  return UNIT_OUTLINE[s.shape]?.map((u) => mapUnit(s, u)) ?? null;
}

/**
 * Snap points from the layout's spaces (owner, 2026-12-25), not from the blocks in them: every
 * corner, the middle of every side (sashing's too) and the middle of every space (blocks, sashing,
 * cornerstones, patches), on the layout (`cut`). Spaces of a known shape are taken whole, so a
 * space trimmed at the layout's edge adds no points where it's cut; other spaces (setting and
 * irregular pieces) use their outline, leaving out what touches the cut.
 */
export function layoutSnaps(
  slots: readonly Slot[],
  cut: readonly [number, number, number, number],
): Pt[] {
  const seen = new Map<string, Pt>();
  // Only on the layout: a trimmed space's whole corners may lie past its edge.
  const add = (p: Pt) => {
    if (
      p[0] < cut[0] - 1e-6 ||
      p[1] < cut[1] - 1e-6 ||
      p[0] > cut[2] + 1e-6 ||
      p[1] > cut[3] + 1e-6
    )
      return;
    seen.set(`${p[0].toFixed(3)},${p[1].toFixed(3)}`, p);
  };
  const half = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const onCut = (p: Pt) =>
    Math.abs(p[0] - cut[0]) < 1e-6 ||
    Math.abs(p[1] - cut[1]) < 1e-6 ||
    Math.abs(p[0] - cut[2]) < 1e-6 ||
    Math.abs(p[1] - cut[3]) < 1e-6;
  for (const s of slots) {
    const poly = spacePolygon(s);
    if (poly) {
      poly.forEach((p, i) => {
        add(p);
        add(half(p, poly[(i + 1) % poly.length]!));
      });
      add(mapUnit(s, UNIT_MIDDLE[s.shape] ?? [0.5, 0.5]));
      continue;
    }
    let start: Pt | null = null;
    let prev: Pt | null = null;
    let cutHere = false;
    const side = (a: Pt, b: Pt, straight: boolean) => {
      if (straight && !onCut(a) && !onCut(b)) add(half(a, b));
    };
    for (const c of s.outline) {
      if (c[0] === 'Z') {
        if (prev && start) side(prev, start, true);
        prev = start;
        continue;
      }
      const p: Pt = c[0] === 'C' ? [c[5], c[6]] : [c[1], c[2]];
      if (onCut(p)) cutHere = true;
      else add(p);
      if (c[0] === 'M') start = p;
      else if (prev) side(prev, p, c[0] === 'L');
      prev = p;
    }
    if (!cutHere) {
      const poly = polygonOf(s.outline);
      // The shoelace area (signedArea is turned for screen y down).
      const a = -signedArea(poly);
      if (Math.abs(a) > 1e-9) {
        let [cx, cy] = [0, 0];
        poly.forEach((p, i) => {
          const q = poly[(i + 1) % poly.length]!;
          const k = p[0] * q[1] - q[0] * p[1];
          cx += (p[0] + q[0]) * k;
          cy += (p[1] + q[1]) * k;
        });
        add([cx / (6 * a), cy / (6 * a)]);
      }
    }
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

// --- Borders for straight-edged shapes (owner, 2026-12-18; 2026-12-25: they grow out from the
// shape, innermost first, as borders do around other layouts) ---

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
 * The polygon moved in by `d` on every side (out when `d` is negative), corners mitred; null when
 * a side would turn inside out (moving in: the shape is too small; moving out: an inward corner
 * closes up).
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

/**
 * Each border's inner and outer edge, innermost first, growing out from the shape's outline (the
 * blocks fill the shape; the finished quilt is the shape plus its borders); null once one doesn't
 * fit.
 */
export function borderRings(shape: readonly Pt[], borders: readonly ShapeBorder[]) {
  const rings: { outer: Pt[]; inner: Pt[]; border: ShapeBorder }[] = [];
  let at = shape.slice();
  let d = 0;
  for (const b of borders) {
    d += b.width;
    const outer = inset(shape, -d);
    if (!outer) return null;
    rings.push({ outer, inner: at, border: b });
    at = outer;
  }
  return rings;
}

/** The path turned by `deg` (clockwise on screen, y down) about `c`; arcs keep their sweep. */
export function turnPath(path: readonly PathCommand[], deg: number, c: Pt): PathCommand[] {
  if (!deg) return path.slice();
  const r = (deg * Math.PI) / 180;
  const [cs, sn] = [Math.cos(r), Math.sin(r)];
  const t = (x: number, y: number): [number, number] => [
    c[0] + (x - c[0]) * cs - (y - c[1]) * sn,
    c[1] + (x - c[0]) * sn + (y - c[1]) * cs,
  ];
  return path.map((cmd): PathCommand => {
    if (cmd[0] === 'Z') return cmd;
    if (cmd[0] === 'C')
      return ['C', ...t(cmd[1], cmd[2]), ...t(cmd[3], cmd[4]), ...t(cmd[5], cmd[6])];
    if (cmd[0] === 'A') return ['A', ...t(cmd[1], cmd[2]), cmd[3]];
    return [cmd[0], ...t(cmd[1], cmd[2])];
  });
}

/** A closed straight path through `pts`. */
export const pathOf = (pts: readonly Pt[]): PathCommand[] => [
  ...pts.map((p, i): PathCommand => [i ? 'L' : 'M', p[0], p[1]]),
  ['Z'],
];

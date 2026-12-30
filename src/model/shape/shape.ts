// Quilt shapes (spec 055, from the prototype on `proto/quilt-shapes`): the finished outline of a
// quilt's blocks. Circle, 45° and 60° diamonds, regular and irregular polygons of 3 to 12 sides,
// round and hexagonal tree skirts. Framework-free; outlines are PathCommand[] in project units,
// the shape upright in the quilt's frame (owner, 2026-12-25: Turn turns the layout, not the shape).
import { dist, signedArea, type Pt } from '../geometry/path';
import type { Units } from '../schema/project';
import type { QuiltShape, QuiltShapeKind } from '../schema/quilt';
import type { PathCommand } from '../schema/shared';

export const SHAPE_KINDS: readonly QuiltShapeKind[] = [
  'circle',
  'diamond45',
  'diamond60',
  'regular',
  'irregular',
  'treeSkirt',
  'hexSkirt',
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

const RAD = Math.PI / 180;
const sidesOf = (s: { sides?: number | undefined }) => s.sides ?? 6;

/** What the shape is called: "Circle", "Regular hexagon", "Irregular, 5 sides"… */
export function shapeName(s: { kind: QuiltShapeKind; sides?: number | undefined }): string {
  switch (s.kind) {
    case 'circle':
      return 'Circle';
    case 'diamond45':
      return '45° diamond';
    case 'diamond60':
      return '60° diamond';
    case 'regular':
      return `Regular ${(POLYGON_NAMES[sidesOf(s)] ?? 'polygon').toLowerCase()}`;
    case 'irregular':
      return `Irregular, ${sidesOf(s)} sides`;
    case 'treeSkirt':
      return 'Round tree skirt';
    case 'hexSkirt':
      return 'Hexagonal tree skirt';
  }
}

// --- Sizes ---

/** Shape sizes by use (owner, 2026-12-18: block size and shape size are set apart). */
export const shapeSizes = (units: Units) => {
  const cm = units === 'cm';
  return [
    { label: 'Mug rug', size: cm ? 20 : 8 },
    { label: 'Table topper', size: cm ? 90 : 36 },
    { label: 'Baby', size: cm ? 100 : 40 },
    { label: 'Throw', size: cm ? 150 : 60 },
    { label: 'Round tablecloth', size: cm ? 180 : 70 },
  ];
};

/** A starting size for a quilt's box: 80% of its narrower side, whole units. */
export const startSize = (w: number, h: number) => Math.max(1, Math.round(0.8 * Math.min(w, h)));

// --- Tree skirts (owner, 2026-12-29) ---

/** Round and hexagonal tree skirts: the outside less a keyhole, a hole in the middle and a slit
 *  from it out to the left. */
export const isSkirt = (k: QuiltShapeKind) => k === 'treeSkirt' || k === 'hexSkirt';

/** A tree skirt's keyhole in project units: a 5 in hole and a 1 in slit, or 12.5 cm and 2 cm. A
 *  hexagonal hole is measured across its corners, as the shape is. */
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

// --- Corners ---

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

/** A point turned `deg` clockwise on screen (y down) about 0, 0. */
const turnPt = ([x, y]: Pt, deg: number): Pt => {
  const [c, n] = [Math.cos(deg * RAD), Math.sin(deg * RAD)];
  return [x * c - y * n, x * n + y * c];
};

/** Degrees the shape is turned by Turn the shape (owner, 2026-12-27: only the other way up):
 *  diamonds a quarter turn, regular polygons 180° / sides, irregular ones a quarter turn. A
 *  hexagonal tree skirt turns its hexagon only (its slit stays on the left), circles never. */
export function shapeTurn(s: Pick<QuiltShape, 'kind' | 'sides' | 'turned'>): number {
  if (!s.turned) return 0;
  switch (s.kind) {
    case 'diamond45':
    case 'diamond60':
    case 'irregular':
      return 90;
    case 'regular':
      return 180 / sidesOf(s);
    default:
      return 0;
  }
}

/** The corners of a straight-sided shape in unit space, before Turn the shape; null for circles
 *  and tree skirts. */
export function unitCorners(s: Pick<QuiltShape, 'kind' | 'sides' | 'corners'>): Pt[] | null {
  switch (s.kind) {
    case 'diamond45':
      return diamondCorners(45);
    case 'diamond60':
      return diamondCorners(60);
    case 'regular':
      return regularCorners(sidesOf(s));
    case 'irregular':
      return s.corners && s.corners.length >= 3
        ? s.corners.map((p): Pt => [p[0], p[1]])
        : regularCorners(sidesOf(s));
    default:
      return null;
  }
}

/** Unit space → project units: scaled by `size`, turned the other way up if it is, moved to
 *  `center`. */
const toQuilt = (s: QuiltShape, center: Pt, p: Pt): Pt => {
  const [x, y] = turnPt(p, shapeTurn(s));
  return [center[0] + x * s.size, center[1] + y * s.size];
};

// --- Outlines ---

/** A hexagonal skirt's hexagon on radius `rad` in unit space: point up (a side on the left), or
 *  side up (a corner on the left, its tip cut off by the slit). */
function skirtHex(s: QuiltShape, rad: number): Pt[] {
  return regularCorners(6).map((p): Pt => {
    const t = s.turned ? turnPt(p, 30) : p;
    return [t[0] * rad * 2, t[1] * rad * 2];
  });
}

/** Borders on a hexagonal tree skirt go round its outside only (owner, 2026-12-29): the hexagon
 *  they grow from, in project units; null for other shapes. */
export function skirtOutside(s: QuiltShape, center: Pt = [0, 0]): Pt[] | null {
  return s.kind === 'hexSkirt' ? skirtHex(s, 0.5).map((p) => toQuilt(s, center, p)) : null;
}

/** A hexagonal tree skirt with borders `d` wide all round: the same keyhole in a hexagon grown by
 *  `d` on every side (a hexagon moved out, corners mitred, is the hexagon bigger); the slit runs out
 *  through the borders. */
export const grownSkirt = (s: QuiltShape, d: number): QuiltShape => ({
  ...s,
  size: s.size + (2 * d) / Math.cos(Math.PI / 6),
});

/** A tree skirt's hole radius and the slit's half width in unit space (the shape's size 1), kept
 *  inside the outline whatever the size: the hole well in, the slit narrower than the hole. */
function keyhole(s: QuiltShape): { r: number; w: number } {
  // Across the corners for a hexagon, as the shape's size is; its sides are cos 30° in from them.
  const flat = s.kind === 'hexSkirt' ? Math.cos(Math.PI / 6) : 1;
  const r = Math.min(Math.max((s.hole ?? 0) / 2 / s.size, 1e-3), 0.4 * 0.5 * flat);
  return { r, w: Math.min((s.slit ?? 0) / 2 / s.size, 0.9 * r * flat) };
}

/** Half a tree skirt's slit, in project units: it runs left from the middle along y = middle. */
export const slitHalf = (s: QuiltShape) => keyhole(s).w * s.size;

/** A tree skirt's outline: one loop round the outside, in along the slit's lower edge, round the
 *  hole the other way and out along its upper edge, so a quilt still has no holes. */
function skirtPath(s: QuiltShape, center: Pt): PathCommand[] {
  const R = 0.5;
  const hexagonal = s.kind === 'hexSkirt';
  const { r, w } = keyhole(s);
  const q = (p: Pt) => toQuilt({ ...s, turned: false }, center, p);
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

/** The shape's outline in project units, its middle at `center`. */
export function shapeOutline(s: QuiltShape, center: Pt = [0, 0]): PathCommand[] {
  if (s.kind === 'circle') {
    const [a, b] = [toQuilt(s, center, [0.5, 0]), toQuilt(s, center, [-0.5, 0])];
    return [['M', ...a], ['A', ...b, 180], ['A', ...a, 180], ['Z']];
  }
  if (isSkirt(s.kind)) return skirtPath(s, center);
  return pathOf(unitCorners(s)!.map((p) => toQuilt(s, center, p)));
}

/** The shape's other way up (owner, 2026-12-27: a Turn the shape button): `names` = [as drawn, the
 *  other way], `turned` = which it is now. Null for a circle or a round tree skirt. */
export function otherWayUp(
  s: Pick<QuiltShape, 'kind' | 'turned'>,
): { names: [string, string]; turned: boolean } | null {
  const turned = !!s.turned;
  switch (s.kind) {
    case 'circle':
    case 'treeSkirt':
      return null;
    case 'diamond45':
    case 'diamond60':
      return { names: ['Long way up and down', 'Long way across'], turned };
    case 'regular':
    case 'hexSkirt':
      return { names: ['Point up', 'Side up'], turned };
    case 'irregular':
      return { names: ['As drawn', 'Turned a quarter'], turned };
  }
}

/** A new shape of `kind` with its defaults: tree skirts get their cutout (and start side up,
 *  owner 2026-12-29), irregular polygons start regular. */
export function newShape(
  kind: QuiltShapeKind,
  o: { size: number; sides: number; units: Units; at: Pt; tree?: number },
): QuiltShape {
  const s: QuiltShape = { kind, size: o.size, at: [o.at[0], o.at[1]] };
  if (kind === 'regular' || kind === 'irregular') s.sides = o.sides;
  if (kind === 'irregular') s.corners = regularCorners(o.sides);
  if (isSkirt(kind)) {
    const tree = o.tree ?? treeHeights(o.units).start;
    Object.assign(s, skirtCutout(o.units), { tree, size: skirtSize(tree, o.units) });
    if (kind === 'hexSkirt') s.turned = true;
  }
  return s;
}

// --- Checks (files are untrusted; the irregular corners table can make anything) ---

/** Whether segments ab and cd cross (not just touch at shared ends). */
function crosses(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const [d1, d2, d3, d4] = [o(c, d, a), o(c, d, b), o(a, b, c), o(a, b, d)];
  return d1 * d2 < -1e-15 && d3 * d4 < -1e-15;
}

/** Why an irregular polygon's corners can't be a shape, or null. */
export function cornersProblem(corners: readonly Pt[]): string | null {
  const n = corners.length;
  if (n < 3 || n > 12) return 'needs 3 to 12 corners';
  if (corners.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1])))
    return 'has a corner that is not a number';
  if (Math.abs(signedArea(corners as Pt[])) < 1e-6) return 'has no area';
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const [a, b] = [corners[i]!, corners[(i + 1) % n]!];
      const [c, d] = [corners[j]!, corners[(j + 1) % n]!];
      if (crosses(a, b, c, d)) return 'crosses itself';
    }
  return null;
}

/** Why a (schema-valid) shape can't be used, or null. */
export function shapeProblem(s: QuiltShape): string | null {
  if ((s.kind === 'regular' || s.kind === 'irregular') && !s.sides) return 'has no number of sides';
  if (s.kind === 'irregular') {
    if (!s.corners) return 'has no corners';
    if (s.corners.length !== s.sides) return 'has a corner count unlike its sides';
    const why = cornersProblem(s.corners);
    if (why) return why;
  }
  if (isSkirt(s.kind)) {
    if (!s.hole || !s.slit) return 'has no hole or slit';
    if (s.hole > 0.8 * s.size) return 'has a hole too big for it';
    if (s.slit > 0.9 * s.hole) return 'has a slit wider than its hole';
  }
  return null;
}

// --- Irregular polygons: the sides and corners table ---

/** An irregular polygon's sides: lengths (unit space × size = project units) and inside angles. */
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

/** Corner `i + 1` moved along side `i` so the side is `length` long (project units). */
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

// --- Path helpers ---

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

/** A closed straight path through `pts`. */
export const pathOf = (pts: readonly Pt[]): PathCommand[] => [
  ...pts.map((p, i): PathCommand => [i ? 'L' : 'M', p[0], p[1]]),
  ['Z'],
];

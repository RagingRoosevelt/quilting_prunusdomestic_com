// Quilt shapes on the layout (spec 055): the layout's repeat laid under the shape, every space the
// shape touches made whole and cut to its outline (owner, 2026-12-25: whole blocks, trimmed
// straight, no gaps). Ids count from the design's origin, so a space keeps its id however the shape
// moves and blocks stay with the layout; ones the shape no longer covers are kept, hidden (owner,
// 2026-12-29). Straight sets and on-point turned (flow) on a rectangle use the same repeat.
import { apply, IDENTITY, invert, mul, type M } from '../geometry/affine';
import type { Pt } from '../geometry/path';
import type { Layout, QuiltShape } from '../schema/quilt';
import type { PathCommand } from '../schema/shared';
import { measure, type Measures } from '../shape/measure';
import { shapeOutline } from '../shape/shape';
import { tile, type Band, type Tiling } from './engine';
import { repeatOf } from './presets';
import type { Bounds, Slot } from './slots';

/** Parity alternates of negative indices come out −1 or −0 (`(i + j) % 2`): the class they mean. */
const fixAlt = (s: Slot): Slot =>
  s.alt < 0 || Object.is(s.alt, -0) ? { ...s, alt: Math.abs(s.alt) } : s;

const UNIT: Pt[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/** The shape in the quilt's frame: upright, its box's top left at 0, 0. */
export interface ShapeFrame {
  outline: PathCommand[];
  /** Where the shape's middle is. */
  middle: Pt;
  box: Bounds;
  measures: Measures;
}

export function shapeFrame(shape: QuiltShape): ShapeFrame {
  const m0 = measure(shapeOutline(shape));
  const middle: Pt = [-m0.box[0], -m0.box[1]];
  const outline = shapeOutline(shape, middle);
  const measures = measure(outline);
  return { outline, middle, box: [0, 0, m0.width, m0.height], measures };
}

/** A turn by `deg` clockwise on screen about `c`. */
const turnAbout = (deg: number, c: Pt): M => {
  const r = (deg * Math.PI) / 180;
  const [cs, sn] = [Math.cos(r), Math.sin(r)];
  return [cs, sn, -sn, cs, c[0] - cs * c[0] + sn * c[1], c[1] - sn * c[0] - cs * c[1]];
};

/** The layout's design coordinates → the quilt's: turned by `flow` and moved so `at` (the shape's
 *  place on the layout) sits under the shape's middle. */
export function designToQuilt(at: Pt, flow: number | undefined, middle: Pt): M {
  const move: M = [1, 0, 0, 1, middle[0] - at[0], middle[1] - at[1]];
  return mul(turnAbout(flow ?? 0, middle), move);
}

/** Each band's index range set to the positions whose pieces reach `box` (quilt units) through
 *  `map`. */
function covering(band: Band, map: M, box: Bounds): Band {
  const back = invert(map);
  const [x0, y0, x1, y1] = box;
  const corners = (
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ] as Pt[]
  ).map((p) => apply(back, p));
  const basis = invert([band.a[0], band.a[1], band.b[0], band.b[1], 0, 0]);
  let [i0, i1, j0, j1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const piece of band.cell) {
    const pts = UNIT.map((u) => apply(piece.transform, u));
    const mid: Pt = [(pts[0]![0] + pts[2]![0]) / 2, (pts[0]![1] + pts[2]![1]) / 2];
    const r = Math.max(...pts.map((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1])));
    const xs = corners.map((p) => p[0]);
    const ys = corners.map((p) => p[1]);
    const grown: Pt[] = [
      [Math.min(...xs) - r, Math.min(...ys) - r],
      [Math.max(...xs) + r, Math.min(...ys) - r],
      [Math.max(...xs) + r, Math.max(...ys) + r],
      [Math.min(...xs) - r, Math.max(...ys) + r],
    ];
    const ij = grown.map((p) => apply(basis, [p[0] - mid[0], p[1] - mid[1]]));
    i0 = Math.min(i0, Math.floor(Math.min(...ij.map((q) => q[0]))) - 1);
    i1 = Math.max(i1, Math.ceil(Math.max(...ij.map((q) => q[0]))) + 1);
    j0 = Math.min(j0, Math.floor(Math.min(...ij.map((q) => q[1]))) - 1);
    j1 = Math.max(j1, Math.ceil(Math.max(...ij.map((q) => q[1]))) + 1);
  }
  return { ...band, i: [i0, i1], j: [j0, j1] };
}

export interface ShapedSpaces {
  slots: Slot[];
  frame: ShapeFrame;
}

/** A shaped quilt's spaces: the repeat under the shape, cut to it; null when the layout has no
 *  repeat (strips, custom sets). */
export function shapedSpaces(layout: Layout, shape: QuiltShape): ShapedSpaces | null {
  const rep = repeatOf(layout);
  if (!rep) return null;
  const frame = shapeFrame(shape);
  const flow = 'flow' in layout ? layout.flow : undefined;
  const map = mul(designToQuilt(shape.at, flow, frame.middle), rep.tiling.map ?? IDENTITY);
  const tiling: Tiling = {
    bands: rep.tiling.bands.map((b) => covering(b, map, frame.box)),
    map,
    clip: frame.outline,
  };
  const slots = tile(tiling).map(fixAlt);
  return { slots: rep.finish ? slots.map(rep.finish) : slots, frame };
}

/** A straight set's or on-point layout's spaces turned by `flow` about the middle of `rect` (its
 *  unturned quilt) and trimmed to it (owner, 2026-12-29: every quilt can turn). */
export function turnedSpaces(layout: Layout, flow: number, rect: Bounds): Slot[] | null {
  const rep = repeatOf(layout);
  if (!rep) return null;
  const middle: Pt = [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2];
  const map = mul(turnAbout(flow, middle), rep.tiling.map ?? IDENTITY);
  const slots = tile({
    bands: rep.tiling.bands.map((b) => covering(b, map, rect)),
    map,
    clip: rect,
  }).map(fixAlt);
  return rep.finish ? slots.map(rep.finish) : slots;
}

/** The layout's spaces near `at` in its design coordinates (unturned, uncut): for snap points. */
export function spacesNear(layout: Layout, at: Pt, reach: number): Slot[] {
  const rep = repeatOf(layout);
  if (!rep) return [];
  const map = rep.tiling.map ?? IDENTITY;
  const box: Bounds = [at[0] - reach, at[1] - reach, at[0] + reach, at[1] + reach];
  const slots = tile({ bands: rep.tiling.bands.map((b) => covering(b, map, box)), map });
  return rep.finish ? slots.map(rep.finish) : slots;
}

/** Ids a layout's repeat can make (negative indices included): content on them is kept, hidden,
 *  when the shape doesn't cover it. */
const DESIGN_ID =
  /^(?:(?:b|p|cs|sash:[vh]|sash:s[ew]|cs:s)(?::m)?:r-?\d+c-?\d+|[bp]:i-?\d+j-?\d+[a-z]?)$/;
export const designId = (id: string) => DESIGN_ID.test(id);

/** Columns and rows of the layout's main grid the shape covers (for the rectangle the quilt is when
 *  the shape is switched off). */
export function coveredCount(slots: readonly Slot[]): [number, number] {
  const rs = new Set<string>();
  const cs = new Set<string>();
  for (const s of slots) {
    const m = /^[bp]:(?:m:)?r(-?\d+)c(-?\d+)$/.exec(s.id) ?? /^[bp]:i(-?\d+)j(-?\d+)/.exec(s.id);
    if (!m) continue;
    const [a, b] = s.id.includes(':i') ? [m[2]!, m[1]!] : [m[1]!, m[2]!];
    rs.add(a);
    cs.add(b);
  }
  return [Math.max(1, cs.size), Math.max(1, rs.size)];
}

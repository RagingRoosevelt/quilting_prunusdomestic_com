// Borders around the quilt center, innermost first. v1 generates the plain strip styles; the
// pieced styles are stored and reported as unsupported until their generators exist.
import type { Border } from '../schema/quilt';
import type { M } from '../geometry/affine';
import type { Pt } from '../geometry/path';
import { borderRings, outward, turning } from '../shape/borders';
import { toPath } from './clip';
import { tile } from './engine';
import { patternBands, type PatternStyle } from './presets';
import { polySlot, rectSlot, type Bounds, type Slot } from './slots';

type Side = 'top' | 'right' | 'bottom' | 'left';

/** Each border style's name, in the order the Borders tab lists them. */
export const BORDER_STYLE_NAMES: Record<Border['style'], string> = {
  'long-horizontal': 'Long horizontal',
  'long-vertical': 'Long vertical',
  mitered: 'Mitered',
  'corner-blocks': 'Corner blocks',
  blocks: 'Blocks',
  'half-drop-blocks': 'Half drop blocks',
  'blocks-aligned-inside': 'Blocks aligned inside',
  'half-drop-aligned': 'Half drop aligned',
  'spaced-squares': 'Spaced squares',
  'tile-squares': 'Tile squares',
  'tile-on-point': 'Tile on point',
  'tile-on-point-corners': 'Tile on point corners',
  diamonds: 'Diamonds',
  'half-drop-diamonds': 'Half drop diamonds',
  'double-diamonds': 'Double diamonds',
  'half-drop-double-diamonds': 'Half drop double diamonds',
  'big-little-diamonds': 'Big & little diamonds',
  'half-drop-big-little-diamonds': 'Half drop big & little diamonds',
  'points-out': 'Points out',
  'points-in': 'Points in',
  'big-little-points-out': 'Big & little points out',
  'big-little-points-in': 'Big & little points in',
};

export function borderSlots(
  borders: Border[],
  center: Bounds,
  /** Columns and rows of a Straight Set, for the "aligned" styles. */
  aligned?: [number, number],
): { slots: Slot[]; bounds: Bounds; unsupported: string[] } {
  const slots: Slot[] = [];
  const unsupported: string[] = [];
  let [x0, y0, x1, y1] = center;
  borders.forEach((b, i) => {
    const n = i + 1;
    const [l, t, r, bt] = b.sides;
    const [X0, Y0, X1, Y1] = [x0 - l, y0 - t, x1 + r, y1 + bt];
    const id = (side: Side) => `border:${n}:${side}`;
    const add = (s: Slot, width: number) => width > 0 && slots.push(s);

    if (b.style === 'mitered') {
      add(
        polySlot(id('top'), [
          [X0, Y0],
          [X1, Y0],
          [x1, y0],
          [x0, y0],
        ]),
        t,
      );
      add(
        polySlot(id('right'), [
          [X1, Y0],
          [X1, Y1],
          [x1, y1],
          [x1, y0],
        ]),
        r,
      );
      add(
        polySlot(id('bottom'), [
          [X1, Y1],
          [X0, Y1],
          [x0, y1],
          [x1, y1],
        ]),
        bt,
      );
      add(
        polySlot(id('left'), [
          [X0, Y1],
          [X0, Y0],
          [x0, y0],
          [x0, y1],
        ]),
        l,
      );
    } else if (b.style === 'long-vertical') {
      add(rectSlot(id('left'), X0, Y0, l, Y1 - Y0), l);
      add(rectSlot(id('right'), x1, Y0, r, Y1 - Y0), r);
      add(rectSlot(id('top'), x0, Y0, x1 - x0, t), t);
      add(rectSlot(id('bottom'), x0, y1, x1 - x0, bt), bt);
    } else if (b.style !== 'long-horizontal') {
      slots.push(...pieced(b, n, [x0, y0, x1, y1], aligned));
    } else {
      add(rectSlot(id('top'), X0, Y0, X1 - X0, t), t);
      add(rectSlot(id('bottom'), X0, y1, X1 - X0, bt), bt);
      add(rectSlot(id('left'), X0, y0, l, y1 - y0), l);
      add(rectSlot(id('right'), x1, y0, r, y1 - y0), r);
    }
    [x0, y0, x1, y1] = [X0, Y0, X1, Y1];
  });
  return { slots, bounds: [x0, y0, x1, y1], unsupported };
}

/** Pattern, turned over or not, and how its counts are found, for each pieced border style. */
const PIECED: Partial<
  Record<
    Border['style'],
    { pattern: PatternStyle; flip?: boolean; aligned?: boolean; corners?: 'on-point' }
  >
> = {
  'corner-blocks': { pattern: 'plain' },
  blocks: { pattern: 'blocks' },
  'half-drop-blocks': { pattern: 'half-drop-blocks' },
  'spaced-squares': { pattern: 'spaced-squares' },
  diamonds: { pattern: 'diamonds' },
  'half-drop-diamonds': { pattern: 'half-drop-diamonds' },
  'double-diamonds': { pattern: 'double-diamonds' },
  'half-drop-double-diamonds': { pattern: 'half-drop-double-diamonds' },
  'big-little-diamonds': { pattern: 'big-little-diamonds' },
  'half-drop-big-little-diamonds': { pattern: 'half-drop-big-little-diamonds' },
  // Points: tips at the band's near side (the quilt) unless turned over.
  'points-in': { pattern: 'points-a' },
  'points-out': { pattern: 'points-a', flip: true },
  'big-little-points-in': { pattern: 'big-little-points' },
  'big-little-points-out': { pattern: 'big-little-points', flip: true },
  'tile-squares': { pattern: 'blocks' },
  'tile-on-point': { pattern: 'diamonds' },
  'tile-on-point-corners': { pattern: 'diamonds', corners: 'on-point' },
  'blocks-aligned-inside': { pattern: 'blocks', aligned: true },
  'half-drop-aligned': { pattern: 'half-drop-blocks', aligned: true },
};

/**
 * Units along the top and bottom and down the sides of a pieced border around `inner`: the layout's
 * columns and rows for aligned styles, else the border's own counts, else the counts giving its
 * pattern its natural proportions (UNIT).
 */
export function borderCounts(
  b: Border,
  inner: Bounds,
  aligned?: [number, number],
): [number, number] {
  const spec = PIECED[b.style] ?? { pattern: 'plain' as const };
  const [x0, y0, x1, y1] = inner;
  const [l, t] = b.sides;
  const auto = (len: number, width: number) =>
    Math.max(1, Math.round(len / Math.max(width * (UNIT[spec.pattern] ?? 1), 1e-9)));
  const pick = (i: 0 | 1, len: number, width: number) =>
    Math.max(1, (spec.aligned ? aligned?.[i] : undefined) ?? b.blocks?.[i] ?? auto(len, width));
  return [pick(0, x1 - x0, t), pick(1, y1 - y0, l)];
}

/** A pattern's natural unit length, in border widths: square blocks and diamonds, 90° points, a
 *  spaced square as long as its gap, a square big shape among big and little ones. Default counts. */
const UNIT: Partial<Record<PatternStyle, number>> = {
  'spaced-squares': 2,
  'double-diamonds': 0.5,
  'half-drop-double-diamonds': 0.5,
  'points-a': 2,
  'big-little-diamonds': 1.5,
  'half-drop-big-little-diamonds': 1.5,
  'big-little-points': 3,
};

/**
 * A pieced border (spec 018): each side a pattern band (spec 017's strip patterns) along the inner
 * edge, from the quilt outward, between square corners. Pieces take colors and fabrics only.
 */
function pieced(b: Border, n: number, inner: Bounds, aligned?: [number, number]): Slot[] {
  const spec = PIECED[b.style] ?? { pattern: 'plain' as const };
  const [x0, y0, x1, y1] = inner;
  const [l, t, r, bt] = b.sides;
  const [W, H] = [x1 - x0, y1 - y0];
  const counts = borderCounts(b, inner, aligned);
  const count = (_len: number, _width: number, i: 0 | 1) => counts[i];
  // Each side: band-local x along it, y from the quilt (0) outward.
  const sides: [Side, number, number, M, Bounds, 0 | 1][] = [
    ['top', t, W, [1, 0, 0, -1, x0, y0], [x0, y0 - t, x1, y0], 0],
    ['bottom', bt, W, [1, 0, 0, 1, x0, y1], [x0, y1, x1, y1 + bt], 0],
    ['left', l, H, [0, 1, -1, 0, x0, y0], [x0 - l, y0, x0, y1], 1],
    ['right', r, H, [0, 1, 1, 0, x1, y0], [x1, y0, x1 + r, y1], 1],
  ];
  const out: Slot[] = [];
  for (const [side, width, len, map, clip, axis] of sides) {
    if (width <= 0 || len <= 0) continue;
    const bands = patternBands({
      style: spec.pattern,
      L: len,
      w: width,
      n: count(len, width, axis),
      across: 1,
      y0: 0,
      kind: 'border',
      prefix: `border:${n}:${side}:`,
      ...(spec.flip ? { flip: true } : {}),
    });
    out.push(...tile({ bands, map, clip }));
  }
  // Corners: squares, or (Tile On Point Corners) a square on point with four triangles around it.
  const corners: [string, Bounds][] = [
    ['tl', [x0 - l, y0 - t, x0, y0]],
    ['tr', [x1, y0 - t, x1 + r, y0]],
    ['br', [x1, y1, x1 + r, y1 + bt]],
    ['bl', [x0 - l, y1, x0, y1 + bt]],
  ];
  for (const [c, [a, bb, cc, d]] of corners) {
    if (cc - a <= 0 || d - bb <= 0) continue;
    const id = `border:${n}:corner:${c}`;
    if (spec.corners !== 'on-point') {
      out.push(rectSlot(id, a, bb, cc - a, d - bb));
      continue;
    }
    const [mx, my] = [(a + cc) / 2, (bb + d) / 2];
    const tri = (k: number, pts: [number, number][]) => ({
      ...polySlot(`${id}:${k}`, pts),
      alt: 1,
    });
    out.push(
      {
        ...polySlot(`${id}:c`, [
          [mx, bb],
          [cc, my],
          [mx, d],
          [a, my],
        ]),
        alt: 0,
      },
      tri(1, [
        [a, bb],
        [mx, bb],
        [a, my],
      ]),
      tri(2, [
        [mx, bb],
        [cc, bb],
        [cc, my],
      ]),
      tri(3, [
        [cc, my],
        [cc, d],
        [mx, d],
      ]),
      tri(4, [
        [a, my],
        [mx, d],
        [a, d],
      ]),
    );
  }
  return out;
}

/** A border's one width round a shape (spec 055): its first side's. */
export const shapeWidth = (b: Border) => Math.max(0, b.sides[0]);

/** Whether a polygon's sides are all one length (a pieced border's count then holds on each). */
export function evenSides(poly: readonly Pt[]): boolean {
  const ls = poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    return Math.hypot(q[0] - p[0], q[1] - p[1]);
  });
  const top = Math.max(...ls);
  return ls.every((l) => Math.abs(l - top) < 1e-6 * top);
}

/** Units along a side of a shape's pieced border: the border's own count when every side is one
 *  length, else the count giving its pattern its natural proportions on that side. */
export function shapeCount(b: Border, len: number, width: number, even: boolean): number {
  const spec = PIECED[b.style] ?? { pattern: 'plain' as const };
  if (even && b.blocks?.[0]) return Math.max(1, b.blocks[0]);
  return Math.max(1, Math.round(len / Math.max(width * (UNIT[spec.pattern] ?? 1), 1e-9)));
}

const CORNERLESS = new Set<Border['style']>(['long-horizontal', 'long-vertical', 'mitered']);

/**
 * A plain border's band along each side of `inner` (out to `outer`, `w` wide). Mitered: mitred at
 * every corner. Long horizontal / Long vertical butt at every corner (owner, 2026-12-30): the side
 * nearer level (upright) runs through to the other's outside edge, the other ends flush with its
 * edge line, as it's sewn; where both lean alike, the side reaching the corner going clockwise runs
 * through (a pinwheel). Mitred throughout when a butted end would run past its side's other end
 * (short sides, wide borders).
 */
function plainBands(
  style: Border['style'],
  inner: Pt[],
  outer: Pt[],
  w: number,
  mitre?: number,
): Pt[][] {
  const m = inner.length;
  const next = (i: number) => (i + 1) % m;
  const s = turning(inner);
  const dir = inner.map((p, i): Pt => {
    const q = inner[next(i)]!;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  });
  const normal = inner.map((_, i) => outward(inner, i, s));
  const lean = (i: number) => Math.abs(dir[i]![style === 'long-horizontal' ? 1 : 0]);
  const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
  // Corner j: the side ending there (a) from where its base ends out to its outside edge (`tail`),
  // and the side starting there (b) from its outside edge in to where its base starts (`head`).
  const corner = (j: number): { tail: Pt[]; head: Pt[] } => {
    const [V, O] = [inner[j]!, outer[j]!];
    const mitred = { tail: [V, O], head: [O, V] };
    if (style === 'mitered' || j === mitre) return mitred;
    const a = (j - 1 + m) % m;
    const [ua, ub, na, nb] = [dir[a]!, dir[j]!, normal[a]!, normal[j]!];
    const turn = (ua[0] * ub[1] - ua[1] * ub[0]) * s;
    if (Math.abs(turn) < 1e-9) return mitred; // straight on
    // Each side's line carried to the other's outside edge.
    const Da: Pt = [V[0] + (ua[0] * w) / dot(ua, nb), V[1] + (ua[1] * w) / dot(ua, nb)];
    const Db: Pt = [V[0] + (ub[0] * w) / dot(ub, na), V[1] + (ub[1] * w) / dot(ub, na)];
    const d = lean(a) - lean(j);
    // s > 0: the sides run clockwise on screen (y down), side a reaching the corner first.
    const aThrough = Math.abs(d) < 1e-6 ? s > 0 : d < 0;
    if (turn > 0)
      return aThrough ? { tail: [V, Da, O], head: [Da, V] } : { tail: [V, Db], head: [O, Db, V] };
    // An inward corner: the side running through takes the square where the bands cross.
    return aThrough ? { tail: [V, Db], head: [O, Db] } : { tail: [Da, O], head: [Da, V] };
  };
  const corners = inner.map((_, j) => corner(j));
  const bands = inner.map((_, i) => [...corners[i]!.head, ...corners[next(i)]!.tail]);
  // Each band must still be a band: its outside edge going back along the side, and round the
  // other way from the shape (it lies outside its base).
  const fits = bands.every((b, i) => {
    const [o1, o0] = [corners[next(i)]!.tail.at(-1)!, corners[i]!.head[0]!];
    return dot([o1[0] - o0[0], o1[1] - o0[1]], dir[i]!) > 1e-9 && turning(b) === -s;
  });
  if (style === 'mitered' || fits) return bands;
  return plainBands('mitered', inner, outer, w, mitre);
}

/**
 * Borders round a quilt shape's straight outline `base` (spec 055 User Story 2), innermost first,
 * one width each. Plain styles are bands (`plainBands`: mitred, or butted at the corners for Long
 * horizontal and Long vertical); pieced styles run a pattern band
 * along each side as on a rectangle, with the style's corner piece where a corner is square and
 * the corner's wedge as one piece at other angles; at an inward corner the runs meet on the mitre.
 * `tooWide`: the first border that closes up an inward corner (it and those outside it aren't made).
 * `mitre`: a corner plain bands always mitre (a tree skirt's slit runs out through it).
 */
export function shapeBorderSlots(
  borders: readonly Border[],
  base: readonly Pt[],
  mitre?: number,
): { slots: Slot[]; outer: Pt[]; width: number; tooWide?: number } {
  const { rings, tooWide } = borderRings(base, borders.map(shapeWidth));
  const slots: Slot[] = [];
  const even = evenSides(base);
  rings.forEach(({ inner, outer, width: w }, k) => {
    if (!w) return;
    const b = borders[k]!;
    const n = k + 1;
    const m = inner.length;
    const s = turning(inner);
    const next = (i: number) => (i + 1) % m;
    const prev = (i: number) => (i - 1 + m) % m;
    if (CORNERLESS.has(b.style)) {
      plainBands(b.style, inner, outer, w, mitre).forEach((p, i) =>
        slots.push(polySlot(`border:${n}:s${i}`, p)),
      );
      return;
    }
    const spec = PIECED[b.style] ?? { pattern: 'plain' as const };
    // A corner turning the polygon's way is outward (a wedge between the runs); else inward.
    const convex = (i: number) => {
      const [a, p, c] = [inner[prev(i)]!, inner[i]!, inner[next(i)]!];
      const k = (p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0]);
      return (
        k * s > 1e-9 * Math.hypot(p[0] - a[0], p[1] - a[1]) * Math.hypot(c[0] - p[0], c[1] - p[1])
      );
    };
    const normals = inner.map((_, i) => outward(inner, i, s));
    const off = (p: Pt, nn: Pt): Pt => [p[0] + nn[0] * w, p[1] + nn[1] * w];
    for (let i = 0; i < m; i++) {
      const [P, Q] = [inner[i]!, inner[next(i)]!];
      const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
      if (L < 1e-9) continue;
      const u: Pt = [(Q[0] - P[0]) / L, (Q[1] - P[1]) / L];
      const nn = normals[i]!;
      // Band-local x along the side from P, y out from the quilt.
      const map: M = [u[0], u[1], nn[0], nn[1], P[0], P[1]];
      // Square ends at outward corners (the corner piece goes there), the mitre at inward ones.
      const clip: Pt[] = [
        P,
        Q,
        convex(next(i)) ? off(Q, nn) : outer[next(i)]!,
        convex(i) ? off(P, nn) : outer[i]!,
      ];
      const bands = patternBands({
        style: spec.pattern,
        L,
        w,
        n: shapeCount(b, L, w, even),
        across: 1,
        y0: 0,
        kind: 'border',
        prefix: `border:${n}:s${i}:`,
        ...(spec.flip ? { flip: true } : {}),
      });
      slots.push(...tile({ bands, map, clip: toPath(clip) }));
    }
    // Corners: the wedge between two runs at each outward corner.
    for (let i = 0; i < m; i++) {
      if (!convex(i)) continue;
      const P = inner[i]!;
      const [na, nb] = [normals[prev(i)]!, normals[i]!];
      const kite: Pt[] = [P, off(P, na), outer[i]!, off(P, nb)];
      const id = `border:${n}:corner:c${i}`;
      const square = Math.abs(na[0] * nb[0] + na[1] * nb[1]) < 1e-6;
      if (!square || spec.corners !== 'on-point') {
        slots.push(polySlot(id, kite));
        continue;
      }
      // Tile On Point Corners: a square on point with four triangles round it.
      const mid = (a: Pt, c: Pt): [number, number] => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      const ms = kite.map((p, j) => mid(p, kite[(j + 1) % 4]!));
      slots.push({ ...polySlot(`${id}:c`, ms), alt: 0 });
      kite.forEach((p, j) =>
        slots.push({
          ...polySlot(`${id}:${j + 1}`, [p, ms[j]!, ms[(j + 3) % 4]!]),
          alt: 1,
        }),
      );
    }
  });
  const last = rings[rings.length - 1];
  return {
    slots,
    outer: last ? last.outer : base.slice(),
    width: rings.reduce((a, r) => a + r.width, 0),
    ...(tooWide !== undefined ? { tooWide } : {}),
  };
}

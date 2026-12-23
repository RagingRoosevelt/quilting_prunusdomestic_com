// Built-in starter content: 13 traditional blocks (plus the four-, five-, seven-, and nine-patch families in their own files) drawn originally as seam lines, 36 basic solid
// colors, and five themed palettes, by Prunus Quilts contributors. Public Domain Mark.
// Default colorings are given as sample points: the patch containing (x, y) gets that color.
import { ASPECT, SHAPE_OUTLINE, shapeSize, type BlockShape } from '@/model/blocks/shape';
import { EPP_CATEGORIES, eppStarters } from './epp';
import type { EppShape, Rosette } from '@/model/schema/epp';
import { SHAPED_BLOCKS, curvedStarter, shapedStarter } from './shaped';
import { SHAPED_CURVES } from './shaped-curves';
import { produce } from 'immer';
import { deriveSeamPatches } from '@/model/blocks/derive';
import { pathPolygon, pointInPolygon } from '@/model/geometry/path';
import { contentVersion } from '@/model/identity';
import type { DataKind, SeamBlock, Segment } from '@/model/schema/block';
import { LIBRARY_FORMAT, LIBRARY_VERSION, type LibraryDoc } from '@/model/schema/library';
import type { Color } from '@/model/schema/palette';
import type { RrqDoc } from '@/model/schema/project';
import { FIVE_PATCH_BLOCKS } from './five-patch';
import { FOUR_PATCH_BLOCKS } from './four-patch';
import { LETTER_BLOCKS, NUMBER_BLOCKS } from './letters';
import { MEDALLION_BLOCKS } from './medallions';
import { NINE_PATCH_BLOCKS } from './nine-patch';
import { PALETTE_COLORINGS } from './palette-colorings';
import { LOG_CABIN_BLOCKS, STRIP_BLOCKS } from './strips';
import { SEVEN_PATCH_BLOCKS } from './seven-patch';

type P = [number, number];

export const STARTER_LIBRARY = {
  name: 'Built-In',
  author: 'Prunus Quilts contributors',
  /** Traditional designs and plain colors (spec 009). */
  license: 'PDM-1.0',
} as const;
type Seam = [P, P] | [P, P, number]; // line, or arc with sweep (degrees)

export const STARTER_COLORS: [string, [number, number, number]][] = [
  ['White', [250, 250, 248]],
  ['Cream', [244, 236, 216]],
  ['Linen', [230, 220, 200]],
  ['Pale Gray', [214, 214, 210]],
  ['Gray', [150, 150, 148]],
  ['Charcoal', [64, 64, 66]],
  ['Black', [24, 24, 26]],
  ['Tan', [205, 180, 140]],
  ['Brown', [120, 80, 50]],
  ['Rust', [168, 74, 44]],
  ['Red', [196, 40, 44]],
  ['Barn Red', [140, 34, 38]],
  ['Pink', [240, 168, 184]],
  ['Rose', [208, 92, 120]],
  ['Coral', [240, 120, 96]],
  ['Orange', [236, 128, 40]],
  ['Gold', [218, 168, 40]],
  ['Yellow', [248, 216, 72]],
  ['Butter', [250, 236, 160]],
  ['Chartreuse', [180, 200, 60]],
  ['Green', [72, 150, 72]],
  ['Forest', [40, 90, 56]],
  ['Sage', [150, 170, 140]],
  ['Mint', [176, 222, 196]],
  ['Teal', [32, 128, 128]],
  ['Aqua', [96, 196, 208]],
  ['Sky', [150, 196, 232]],
  ['Blue', [48, 104, 176]],
  ['Indigo', [38, 52, 110]],
  ['Navy', [28, 36, 72]],
  ['Lavender', [190, 170, 220]],
  ['Purple', [112, 64, 150]],
  ['Plum', [96, 40, 80]],
  ['Brick', [178, 90, 70]],
  ['Olive', [112, 112, 48]],
  ['Denim', [90, 120, 160]],
];
const C = Object.fromEntries(STARTER_COLORS.map(([name], i) => [name, i]));

/** Themed palettes; color names are unique across the library (they're the colors' ids). */
export const STARTER_PALETTES: { name: string; colors: [string, [number, number, number]][] }[] = [
  {
    name: 'Pastels',
    colors: [
      ['Blush', [248, 204, 210]],
      ['Peach', [250, 214, 184]],
      ['Lemon Chiffon', [252, 240, 186]],
      ['Pistachio', [204, 232, 196]],
      ['Seafoam', [190, 230, 220]],
      ['Powder Blue', [190, 214, 238]],
      ['Periwinkle', [196, 200, 240]],
      ['Lilac', [214, 198, 232]],
    ],
  },
  {
    name: 'Darks',
    colors: [
      ['Midnight', [20, 24, 48]],
      ['Espresso', [60, 40, 30]],
      ['Oxblood', [90, 20, 28]],
      ['Hunter', [30, 60, 40]],
      ['Slate', [60, 70, 84]],
      ['Aubergine', [60, 28, 60]],
      ['Deep Teal', [16, 72, 80]],
      ['Graphite', [44, 44, 48]],
    ],
  },
  {
    name: 'Gems',
    colors: [
      ['Ruby', [155, 17, 30]],
      ['Garnet', [115, 54, 53]],
      ['Citrine', [228, 200, 30]],
      ['Topaz', [230, 150, 50]],
      ['Emerald', [0, 128, 80]],
      ['Aquamarine', [110, 200, 190]],
      ['Sapphire', [15, 82, 186]],
      ['Amethyst', [153, 102, 204]],
    ],
  },
  {
    name: 'Neon',
    colors: [
      ['Neon Pink', [255, 40, 160]],
      ['Hot Coral', [255, 80, 90]],
      ['Neon Orange', [255, 110, 20]],
      ['Neon Yellow', [240, 255, 30]],
      ['Neon Green', [60, 255, 60]],
      ['Electric Cyan', [0, 240, 255]],
      ['Neon Blue', [30, 140, 255]],
      ['Neon Purple', [180, 40, 255]],
    ],
  },
  {
    name: 'Traditional',
    colors: [
      ['Muslin', [238, 228, 205]],
      ['Shirting', [244, 240, 228]],
      ['Turkey Red', [178, 34, 34]],
      ['Double Pink', [220, 120, 150]],
      ['Cheddar', [232, 150, 40]],
      ['Poison Green', [60, 140, 60]],
      ['Prussian Blue', [30, 50, 90]],
      ['Madder Brown', [110, 50, 30]],
    ],
  },
];

interface StarterBlock {
  name: string;
  /** Finished size in inches (default 10); a shaped block's side. */
  size?: number;
  /** Shaped blocks (spec 026). */
  shape?: BlockShape;
  /** Category path in the built-in library ("Stars/Eight-point stars"). */
  category: string;
  seams: Seam[];
  base: number;
  points: [number, number, number][];
  /** Width × height in inches when not square (data strips). */
  dims?: [number, number];
  /** Data places (spec 025): x, y, day number; the piece there keeps its color under it. */
  days?: Place[];
  /** A data block (spec 025) of this kind. */
  data?: DataKind;
  /** A shorter variant of the named month data block, not a block of its own. */
  variantOf?: [name: string, days: 28 | 29 | 30];
}

/** A data block (spec 025): `n` equal upright bars, days 1…`used` numbered, the rest black. */
const dataBars = (
  name: string,
  category: string,
  n: number,
  used: number,
  dims: [number, number],
): StarterBlock => ({
  name,
  category,
  dims,
  seams: Array.from({ length: n - 1 }, (_, i): Seam => [
    [(i + 1) / n, 0],
    [(i + 1) / n, 1],
  ]),
  base: C.Cream!,
  points: Array.from({ length: n - used }, (_, i): [number, number, number] => [
    (used + i + 0.5) / n,
    0.5,
    C.Black!,
  ]),
  days: Array.from({ length: used }, (_, i): [number, number, number] => [
    (i + 0.5) / n,
    0.5,
    i + 1,
  ]),
});
/** A data block whose `n` strips meet at the top left corner, day 1 there: strips turning the
 *  corner as quarter rings (`arcs`, the last taking the far corner), nested L shapes (`square`,
 *  each L two straight bars, down from the top and in from the left, so it sews on log cabin
 *  style), or a `fan` of wedges between straight lines from the corner at equal angles. Days
 *  1…`used` numbered, the rest black. */
const dataCorner = (
  name: string,
  category: string,
  n: number,
  used: number,
  style: 'arcs' | 'square' | 'fan',
): StarterBlock => {
  /** Where a fan line at `deg` from the top edge meets the far edge. */
  const edge = (deg: number): P => {
    const t = (deg * Math.PI) / 180;
    return deg <= 45 ? [1, Math.tan(t)] : [1 / Math.tan(t), 1];
  };
  const seams = Array.from({ length: n - 1 }, (_, i): Seam[] => {
    const r = (i + 1) / n;
    // Arcs: + sweep is counterclockwise on screen (y down), so top edge to left edge is −90.
    if (style === 'arcs') return [[[r, 0], [0, r], -90]];
    if (style === 'fan') return [[[0, 0], edge(90 * r)]];
    // The L's corner seam runs on through the next strip, splitting it into two bars.
    return [
      [
        [r, 0],
        [r, Math.min(1, r + 1 / n)],
      ],
      [
        [r, r],
        [0, r],
      ],
    ];
  }).flat();
  // Each strip's places: halfway across it (on the diagonal), along its wedge's middle line, or
  // (square) the middle of each of its bars.
  const at = (k: number): [number, number][] => {
    if (style === 'fan') {
      const t = ((k + 0.5) * Math.PI) / 2 / n;
      return [[0.6 * Math.cos(t), 0.6 * Math.sin(t)]];
    }
    const m = (k + 0.5) / n;
    if (style === 'arcs') return [[m / Math.SQRT2, m / Math.SQRT2]];
    const [lo, hi] = [k / n, (k + 1) / n];
    return k
      ? [
          [m, hi / 2],
          [lo / 2, m],
        ]
      : [[m, m]];
  };
  return {
    name,
    category,
    dims: [n, n],
    seams,
    base: C.Cream!,
    points: Array.from({ length: n - used }, (_, i) => used + i).flatMap((k) =>
      at(k).map((p): [number, number, number] => [...p, C.Black!]),
    ),
    days: Array.from({ length: used }, (_, i) => i).flatMap((k) =>
      at(k).map((p): [number, number, number] => [...p, k + 1]),
    ),
  };
};
/** A data place: x, y, day number, and the value slot (absent: A). */
type Place = [number, number, number, number?];
/** A spike's day places: the spike (value A), the piece across its `inner` side (B) and the piece
 *  across its `outer` side (C), each just over that side from the spike. */
const spikePlaces = (spike: [P, P, P], inner: [P, P], outer: [P, P], n: number): Place[] => {
  const c: P = [
    (spike[0][0] + spike[1][0] + spike[2][0]) / 3,
    (spike[0][1] + spike[1][1] + spike[2][1]) / 3,
  ];
  const across = ([u, v]: [P, P]): P => {
    const m: P = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
    const l = Math.hypot(m[0] - c[0], m[1] - c[1]);
    return [m[0] + ((m[0] - c[0]) / l) * 0.004, m[1] + ((m[1] - c[1]) / l) * 0.004];
  };
  return [
    [...c, n],
    [...across(inner), n, 1],
    [...across(outer), n, 2],
  ];
};
/** A data block of `n` wedges between straight lines from the center, each wedge holding a slim
 *  spike, the spikes spiraling outward day by day clockwise from the top (or, not `spiral`, all at
 *  one distance from the center): a square, or a hexagon (`shape`). Each spike is two straight seams across its wedge, so it can be paper pieced. */
const dataSwirl = (
  name: string,
  category: string,
  n: number,
  shape?: 'hexagon',
  spiral = true,
): StarterBlock => {
  // Worked in true proportions (width 1), stored in the unit square.
  const a = shape ? ASPECT[shape] : 1;
  const outline: P[] = (shape ? SHAPE_OUTLINE[shape] : SQUARE).map(([x, y]) => [x, y * a]);
  const hub: P = [0.5, a / 2];
  const rays = Array.from({ length: n }, (_, k): P => {
    const t = ((-90 + (360 * k) / n) * Math.PI) / 180;
    const [dx, dy] = [Math.cos(t), Math.sin(t)];
    // Nearest crossing of the ray with the outline.
    let best = Infinity;
    outline.forEach(([x1, y1], i) => {
      const [x2, y2] = outline[(i + 1) % outline.length]!;
      const [ex, ey] = [x2 - x1, y2 - y1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) return;
      const s = ((x1 - hub[0]) * ey - (y1 - hub[1]) * ex) / den;
      const u = ((x1 - hub[0]) * dy - (y1 - hub[1]) * dx) / den;
      if (s > 1e-9 && u > -1e-9 && u < 1 + 1e-9) best = Math.min(best, s);
    });
    return [hub[0] + dx * best, hub[1] + dy * best];
  });
  /** The point on ray `k` at distance `r` from the center (in half widths; 1 = the edge's middle),
   *  or its end (`r` = Infinity). */
  const along = (k: number, r: number): P => {
    const [x, y] = rays[k % n]!;
    const f = Math.min(1, (r * 0.5) / Math.hypot(x - hub[0], y - hub[1]));
    return [hub[0] + (x - hub[0]) * f, (hub[1] + (y - hub[1]) * f) / a];
  };
  // A swirl's spikes step outward day by day, a round spiral, each tip at the outer corner of the
  // next day's spike (the last one's where an extra day's would be).
  const from = (k: number) => 0.3 + (n > 1 ? (0.38 * k) / (n - 1) : 0);
  // The inner corner reaches in toward the center, so the spike fills more of its wedge. A
  // pinwheel's spikes run from `lo` to `hi`: ¼ to ¾ of the way to a hexagon's corners, the same
  // distances in a square of its width. Each tip meets the middle of the next spike's long side.
  const [lo, hi] = [2 / Math.sqrt(3) / 4, 6 / Math.sqrt(3) / 4];
  const spike = (k: number): [P, P, P] =>
    spiral
      ? [along(k, from(k) - 0.18), along(k, from(k) + 0.2), along(k + 1, from(k + 1) + 0.2)]
      : [along(k, lo), along(k, hi), along(k + 1, (lo + hi) / 2)];
  const seams: Seam[] = Array.from({ length: n }, (_, k): Seam[] => {
    const [p1, p2, q] = spike(k);
    return [
      [along(k, 0), along(k, Infinity)],
      [p1, q],
      [p2, q],
    ];
  }).flat();
  return {
    name,
    category,
    ...(shape ? { shape, size: n / Math.sqrt(3) } : { dims: [n, n] as [number, number] }),
    seams,
    base: C.White!,
    points: [],
    days: Array.from({ length: n }, (_, k) => {
      const [p1, p2, q] = spike(k);
      return spikePlaces([p1, p2, q], [p1, q], [p2, q], k + 1);
    }).flat(),
  };
};
const SQUARE: P[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
/** A data block in four square quarters, each a fan of seams toward a spot on its inner edge, each
 *  quarter the last turned a quarter turn clockwise (as the paper pieced block it's drawn from).
 *  The spikes are all one triangle, turned about the block's center into a ring, a spike per day
 *  clockwise from the left, the first quarters taking the extra days. A spike's inner corner and
 *  its tip lie on a line from the block's center. Its outer side is one straight seam from the
 *  edge, past the tip, along the spike and on past its third corner to the next spike (a white gap
 *  between them). Its base runs on straight inward past its inner corner to the quarter's edge or
 *  an earlier spike's seam, so the fan's seams nearly, but don't quite, meet. A quarter's first
 *  spike lies against its edge. */
const dataQuarters = (
  name: string,
  category: string,
  n: number,
  /** Spikes in every quarter, larger, spaced evenly (the spikes past `n` plain, at the bottom);
   *  else the days split, at the photo's size. */
  each?: number,
): StarterBlock => {
  // Worked in the top left quarter, its fan toward the block's middle line left of the center,
  // then turned. Distances from the center in block widths, measured off the photo.
  const O: P = [0.5, 0.5];
  const polar = (deg: number, r: number): P => {
    const t = (deg * Math.PI) / 180;
    return [O[0] + r * Math.cos(t), O[1] + r * Math.sin(t)];
  };
  /** Where the line from `a` through `b` leaves the quarter, beyond `b`. */
  const end = (a: P, b: P): P => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(
      dx < 0 ? -b[0] / dx : dx > 0 ? (0.5 - b[0]) / dx : Infinity,
      dy < 0 ? -b[1] / dy : dy > 0 ? (0.5 - b[1]) / dy : Infinity,
    );
    return [b[0] + dx * t, b[1] + dy * t];
  };
  // Quarter q's point, a quarter turn clockwise per quarter about the block's center.
  const place = ([x, y]: P, q: number): P => {
    let [u, v] = [x - 0.5, y - 0.5];
    for (let i = 0; i < q; i++) [u, v] = [-v, u];
    return [0.5 + u, 0.5 + v];
  };
  const seams: Seam[] = [
    [
      [0.5, 0],
      [0.5, 1],
    ],
    [
      [0, 0.5],
      [1, 0.5],
    ],
  ];
  const days: Place[] = [];
  let day = 1;
  for (let q = 0; q < 4; q++) {
    const m = each ?? Math.floor(n / 4) + (q < n % 4 ? 1 : 0);
    // Spike j at 180° + j·step: inner corner b, tip t, third corner a. With `each`, fewer,
    // larger spikes spaced evenly round the ring (two a quarter: 45° apart).
    const [step, turn, rb, ra, rt] = each
      ? [90 / each, 18, 0.22, 0.33, 0.45]
      : [90 / m, 7, 0.27, 0.342, 0.415];
    const b = (j: number): P => (j === m ? O : polar(180 + j * step, rb));
    const t = (j: number) => polar(180 + j * step, rt);
    const a = (j: number) => polar(180 + j * step + turn, ra);
    const line = (p: P, r: P): Seam => [place(p, q), place(r, q)];
    /** Where spike j's outer side, run on inward past its third corner, meets the next spike's
     *  inner side (after the last spike, the quarter's edge). */
    const rest = (j: number): P => {
      if (j === m - 1) return end(t(j), a(j));
      const [p, r] = [t(j), a(j)];
      const [o, e] = [b(j + 1), t(j + 1)];
      const [dx, dy, ex, ey] = [r[0] - p[0], r[1] - p[1], e[0] - o[0], e[1] - o[1]];
      const k = ((o[0] - p[0]) * ey - (o[1] - p[1]) * ex) / (dx * ey - dy * ex);
      return [p[0] + dx * k, p[1] + dy * k];
    };
    // A spike's base runs on straight inward past its inner corner, to the quarter's edge or an
    // earlier spike's line, whichever comes first.
    const feet: [P, P][] = [];
    const foot = (j: number): P => {
      const [p, d] = [b(j), [b(j)[0] - a(j)[0], b(j)[1] - a(j)[1]] as P];
      let best = end(a(j), b(j));
      let bestK = Math.hypot(best[0] - p[0], best[1] - p[1]) / Math.hypot(...d);
      for (const [o, f] of feet) {
        const e: P = [f[0] - o[0], f[1] - o[1]];
        const den = d[0] * e[1] - d[1] * e[0];
        if (Math.abs(den) < 1e-12) continue;
        const k = ((o[0] - p[0]) * e[1] - (o[1] - p[1]) * e[0]) / den;
        const u = ((o[0] - p[0]) * d[1] - (o[1] - p[1]) * d[0]) / den;
        if (k > 1e-9 && k < bestK && u > -1e-9 && u < 1 + 1e-9) {
          bestK = k;
          best = [p[0] + d[0] * k, p[1] + d[1] * k];
        }
      }
      feet.push([p, best]);
      return best;
    };
    for (let j = 0; j < m; j++) {
      // The spike's outer side is one straight seam, from the quarter's edge past its tip, along
      // the spike and on past its third corner to the next spike. Spike 0 lies on the quarter's
      // edge.
      if (j > 0) seams.push(line(b(j), foot(j)), line(a(j), end(a(j), t(j))));
      seams.push(line(b(j), a(j)), line(b(j), t(j)), line(t(j), rest(j)));
      let d: number | undefined = day++;
      if (each) {
        // Spike k of 4·each, clockwise from the left. The spikes past `n` are plain, centered on
        // the bottom; the days run on clockwise from the gap, day 1 just after it.
        const all = 4 * each;
        const k = q * each + j;
        const gap = all - n;
        const first = Math.round((3 * all) / 4 - (gap - 1) / 2) + gap; // after the bottom gap
        const i = (((k - first) % all) + all) % all;
        d = i < n ? i + 1 : undefined;
      }
      // The spike (A), the inner piece across its base (B), the outer piece across its outer side
      // (C).
      if (d)
        for (const [x, y, ...rest] of spikePlaces(
          [b(j), a(j), t(j)],
          [b(j), a(j)],
          [a(j), t(j)],
          d,
        ))
          days.push([...place([x, y], q), ...rest] as Place);
    }
  }
  return { name, category, dims: [n, n], seams, base: C.White!, points: [], days };
};
/** A month data block and its 30, 29 and 28-day variants. */
const monthFamily = (
  name: string,
  make: (name: string, used: number) => StarterBlock,
): StarterBlock[] => [
  { ...make(name, 31), data: 'month' },
  ...([30, 29, 28] as const).map((d): StarterBlock => ({
    ...make(`${name} ${d}`, d),
    variantOf: [name, d],
  })),
];
const DATA_BLOCKS: StarterBlock[] = [
  ...monthFamily('Month Strip', (nm, d) => dataBars(nm, 'Data/Months', 31, d, [31, 31])),
  ...monthFamily('Curved Month Strip', (nm, d) => dataCorner(nm, 'Data/Months', 31, d, 'arcs')),
  ...monthFamily('Cornered Month Strip', (nm, d) => dataCorner(nm, 'Data/Months', 31, d, 'square')),
  ...monthFamily('Month Fan', (nm, d) => dataCorner(nm, 'Data/Months', 31, d, 'fan')),
  ...monthFamily('Month Swirl', (nm, d) => dataSwirl(nm, 'Data/Months', d)),
  ...monthFamily('Hexagon Month Swirl', (nm, d) => dataSwirl(nm, 'Data/Months', d, 'hexagon')),
  ...monthFamily('Month Pinwheel', (nm, d) => dataSwirl(nm, 'Data/Months', d, undefined, false)),
  ...monthFamily('Hexagon Month Pinwheel', (nm, d) =>
    dataSwirl(nm, 'Data/Months', d, 'hexagon', false),
  ),
  ...monthFamily('Quartered Month Pinwheel', (nm, d) => dataQuarters(nm, 'Data/Months', d)),
  { ...dataBars('Week Strip', 'Data/Weeks', 7, 7, [7, 7]), data: 'week' },
  { ...dataCorner('Curved Week Strip', 'Data/Weeks', 7, 7, 'arcs'), data: 'week' },
  { ...dataCorner('Cornered Week Strip', 'Data/Weeks', 7, 7, 'square'), data: 'week' },
  { ...dataCorner('Week Fan', 'Data/Weeks', 7, 7, 'fan'), data: 'week' },
  { ...dataSwirl('Week Swirl', 'Data/Weeks', 7), data: 'week' },
  { ...dataSwirl('Hexagon Week Swirl', 'Data/Weeks', 7, 'hexagon'), data: 'week' },
  { ...dataSwirl('Week Pinwheel', 'Data/Weeks', 7, undefined, false), data: 'week' },
  { ...dataSwirl('Hexagon Week Pinwheel', 'Data/Weeks', 7, 'hexagon', false), data: 'week' },
  { ...dataQuarters('Quartered Week Pinwheel', 'Data/Weeks', 7, 2), data: 'week' },
  { ...dataBars('Day Square', 'Data/Days', 1, 1, [1, 1]), data: 'day' },
];

const t = 1 / 3;
const rect = (x0: number, y0: number, x1: number, y1: number, k = 8): Seam[] => {
  const [a, b, c, d] = [x0 / k, y0 / k, x1 / k, y1 / k];
  return [
    [
      [a, b],
      [c, b],
    ],
    [
      [c, b],
      [c, d],
    ],
    [
      [c, d],
      [a, d],
    ],
    [
      [a, d],
      [a, b],
    ],
  ];
};
const grid3: Seam[] = [
  [
    [t, 0],
    [t, 1],
  ],
  [
    [2 * t, 0],
    [2 * t, 1],
  ],
  [
    [0, t],
    [1, t],
  ],
  [
    [0, 2 * t],
    [1, 2 * t],
  ],
];
const cross: Seam[] = [
  [
    [0.5, 0],
    [0.5, 1],
  ],
  [
    [0, 0.5],
    [1, 0.5],
  ],
];
const diagonals: Seam[] = [
  [
    [0, 0],
    [1, 1],
  ],
  [
    [0, 1],
    [1, 0],
  ],
];
const x = (x0: number, y0: number): Seam[] => [
  [
    [x0, y0],
    [x0 + t, y0 + t],
  ],
  [
    [x0 + t, y0],
    [x0, y0 + t],
  ],
];

// Log cabin on an 8-unit grid: center, then three rounds of logs (light top/right, dark bottom/left),
// in sewing order: each runs the whole side of what's sewn so far, over the end of the log before it.
const logs = [
  [3, 2, 5, 3],
  [5, 2, 6, 5],
  [3, 5, 6, 6],
  [2, 2, 3, 6],
  [2, 1, 6, 2],
  [6, 1, 7, 6],
  [2, 6, 7, 7],
  [1, 1, 2, 7],
  [1, 0, 7, 1],
  [7, 0, 8, 7],
  [1, 7, 8, 8],
  [0, 0, 1, 8],
] as const;
const logColors = [C.Cream, C.Linen, C.Indigo, C.Navy];

/** A grid or shaped-kit block as a starter block (color letters to built-in colors). */
function fromKit(b: {
  name: string;
  size: number;
  shape?: BlockShape;
  category: string;
  seams: Seam[];
  points: [number, number, string][];
}): StarterBlock {
  return {
    name: b.name,
    size: b.size,
    ...(b.shape ? { shape: b.shape } : {}),
    category: b.category,
    seams: b.seams,
    base: C.Cream!,
    points: b.points.map(([x, y, color]): [number, number, number] => [x, y, C[color]!]),
  };
}

export const STARTER_BLOCKS: StarterBlock[] = [
  {
    name: 'Four Patch',
    category: 'N-Patch/Four-patch',
    seams: cross,
    base: C.Cream!,
    points: [
      [0.25, 0.25, C.Red!],
      [0.75, 0.75, C.Red!],
    ],
  },
  {
    name: 'Nine Patch',
    category: 'N-Patch/Nine-patch',
    seams: grid3,
    base: C.Cream!,
    points: [
      [0.17, 0.17, C.Blue!],
      [0.83, 0.17, C.Blue!],
      [0.5, 0.5, C.Blue!],
      [0.17, 0.83, C.Blue!],
      [0.83, 0.83, C.Blue!],
    ],
  },
  {
    name: 'Half-Square Triangle',
    category: 'N-Patch',
    seams: [
      [
        [0, 0],
        [1, 1],
      ],
    ],
    base: C.Cream!,
    points: [[0.75, 0.25, C.Teal!]],
  },
  {
    name: 'Pinwheel',
    category: 'N-Patch/Four-patch',
    seams: [...cross, ...diagonals],
    base: C.White!,
    points: [
      [0.33, 0.17, C.Orange!],
      [0.83, 0.33, C.Orange!],
      [0.67, 0.83, C.Orange!],
      [0.17, 0.67, C.Orange!],
    ],
  },
  {
    name: 'Hourglass',
    category: 'N-Patch/Four-patch',
    seams: diagonals,
    base: C.Cream!,
    points: [
      [0.5, 0.2, C.Plum!],
      [0.5, 0.8, C.Plum!],
    ],
  },
  {
    name: 'Flying Geese',
    category: 'N-Patch',
    seams: [
      [
        [0, 0.5],
        [1, 0.5],
      ],
      [
        [0, 0.5],
        [0.5, 0],
      ],
      [
        [0.5, 0],
        [1, 0.5],
      ],
      [
        [0, 1],
        [0.5, 0.5],
      ],
      [
        [0.5, 0.5],
        [1, 1],
      ],
    ],
    base: C.Sky!,
    points: [
      [0.5, 0.3, C.Forest!],
      [0.5, 0.8, C.Forest!],
    ],
  },
  {
    name: 'Square in a Square',
    category: 'Medallions',
    seams: [
      [
        [0.5, 0],
        [1, 0.5],
      ],
      [
        [1, 0.5],
        [0.5, 1],
      ],
      [
        [0.5, 1],
        [0, 0.5],
      ],
      [
        [0, 0.5],
        [0.5, 0],
      ],
    ],
    base: C.Gold!,
    points: [[0.5, 0.5, C['Barn Red']!]],
  },
  {
    name: 'Rail Fence',
    category: 'Strips/Strips',
    seams: [
      [
        [t, 0],
        [t, 1],
      ],
      [
        [2 * t, 0],
        [2 * t, 1],
      ],
    ],
    base: C.Mint!,
    points: [
      [0.5, 0.5, C.Teal!],
      [0.83, 0.5, C.Forest!],
    ],
  },
  {
    name: 'Basic Log Cabin',
    category: 'Strips/Log Cabin',
    seams: [...rect(3, 3, 5, 5), ...logs.flatMap(([a, b, c, d]) => rect(a, b, c, d))],
    base: C.Cream!,
    points: [
      [0.5, 0.5, C.Red!],
      ...logs.map(([a, b, c, d], i): [number, number, number] => [
        (a + c) / 16,
        (b + d) / 16,
        logColors[(i % 4 >= 2 ? 2 : 0) + (Math.floor(i / 4) % 2)]!,
      ]),
    ],
  },
  {
    name: 'Churn Dash',
    category: 'N-Patch/Nine-patch',
    seams: [
      ...grid3,
      [
        [t, 0],
        [0, t],
      ],
      [
        [2 * t, 0],
        [1, t],
      ],
      [
        [1, 2 * t],
        [2 * t, 1],
      ],
      [
        [0, 2 * t],
        [t, 1],
      ],
      [
        [t, 1 / 6],
        [2 * t, 1 / 6],
      ],
      [
        [t, 5 / 6],
        [2 * t, 5 / 6],
      ],
      [
        [1 / 6, t],
        [1 / 6, 2 * t],
      ],
      [
        [5 / 6, t],
        [5 / 6, 2 * t],
      ],
    ],
    base: C.Cream!,
    points: [
      [0.22, 0.22, C.Brick!],
      [0.78, 0.22, C.Brick!],
      [0.78, 0.78, C.Brick!],
      [0.22, 0.78, C.Brick!],
      [0.5, 0.25, C.Brick!],
      [0.5, 0.75, C.Brick!],
      [0.25, 0.5, C.Brick!],
      [0.75, 0.5, C.Brick!],
    ],
  },
  {
    name: 'Ohio Star',
    category: 'Stars/Eight-point stars',
    seams: [...grid3, ...x(t, 0), ...x(0, t), ...x(2 * t, t), ...x(t, 2 * t)],
    base: C.Cream!,
    points: [
      [0.5, 0.5, C.Red!],
      [0.39, 0.17, C.Navy!],
      [0.61, 0.17, C.Navy!],
      [0.39, 0.83, C.Navy!],
      [0.61, 0.83, C.Navy!],
      [0.17, 0.39, C.Navy!],
      [0.17, 0.61, C.Navy!],
      [0.83, 0.39, C.Navy!],
      [0.83, 0.61, C.Navy!],
    ],
  },
  {
    name: "Drunkard's Path",
    category: 'Curves',
    seams: [[[0.6, 0], [0, 0.6], -90]],
    base: C.Cream!,
    points: [[0.2, 0.2, C.Denim!]],
  },
  ...[
    ...FOUR_PATCH_BLOCKS,
    ...FIVE_PATCH_BLOCKS,
    ...SEVEN_PATCH_BLOCKS,
    ...NINE_PATCH_BLOCKS,
    ...LETTER_BLOCKS,
    ...NUMBER_BLOCKS,
    ...LOG_CABIN_BLOCKS,
    ...STRIP_BLOCKS,
    ...MEDALLION_BLOCKS,
    ...SHAPED_BLOCKS.map(shapedStarter),
    ...SHAPED_CURVES.map(curvedStarter),
  ].map(fromKit),
  ...DATA_BLOCKS,
];

// --- Built-in library (spec 008) ---------------------------------------------------------------

export const LIBRARY_ID = 'rrquilts-starter';
/** Blocks renamed to the reference book's names (lettered variants to its numbers, 2026-10-20):
 *  each keeps the id its former name gave it, so projects and annotations still find it. */
const FORMER: Record<string, string> = {
  'Double Irish Chain I': 'Double Irish Chain A',
  'Double Irish Chain II': 'Double Irish Chain B',
  "King's Crown II": "King's Crown B",
  'Providence Block II': 'Providence Block B',
  "Joseph's Coat II": "Joseph's Coat B",
  'Mexican Cross I': 'Mexican Cross A',
  "Grandmother's Own III": "Grandmother's Own C",
  "Grandmother's Own IV": "Grandmother's Own D",
  "Grandmother's Cross II": "Grandmother's Cross B",
  'Dove in a Window II': 'Dove in a Window B',
  'Red Cross I': 'Red Cross A',
  'Nine-Patch Variation I': 'Nine-Patch Variation A',
  'Nine-Patch Variation II': 'Nine-Patch Variation B',
  'Basketweave I': 'Basketweave A',
  'Tree Everlasting I': 'Tree Everlasting A',
  'Hourglass II': 'Hourglass B',
  'Hourglass III': 'Hourglass C',
  'Handy Andy II': 'Handy Andy B',
  'Flying Dutchman II': 'Flying Dutchman B',
  'Arizona II': 'Arizona B',
  'Attic Window I': 'Attic Window A',
  'Steps to the Altar II': 'Steps to the Altar B',
  'Railroad II': 'Railroad B',
  'Rolling Pinwheel II': 'Rolling Pinwheel B',
  'Shoofly II': 'Shoofly B',
  'Double Pinwheel III': 'Double Pinwheel C',
  'Greek Cross II': 'Greek Cross B',
  'New Album I': 'New Album A',
  'Single Wedding Ring II': 'Single Wedding Ring B',
};
const libId = (name: string) =>
  `rrquilts.${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')}`;
const credit = (name: string) => ({
  libraryId: LIBRARY_ID,
  itemId: libId(FORMER[name] ?? name),
  revision: 1,
  name,
  library: STARTER_LIBRARY.name,
  author: STARTER_LIBRARY.author,
  license: STARTER_LIBRARY.license,
});

export interface BuiltinItems {
  colors: Color[];
  blocks: SeamBlock[];
  /** EPP shapes (with their category) and rosettes (specs 027, 050). */
  eppShapes?: (EppShape & { category: string })[];
  rosettes?: Rosette[];
}

/**
 * The built-in library in inches, with deterministic ids (`rrquilts.<name>`, and n1/s1/p1… inside
 * blocks) so its content versions are stable across app loads.
 */
export function builtinItems(): BuiltinItems {
  // Deriving hundreds of blocks' patches is slow: build once, hand out copies (callers mutate).
  return structuredClone((built ??= buildItems()));
}
let built: BuiltinItems | undefined;
function buildItems(): BuiltinItems {
  const colors: Color[] = [...STARTER_COLORS, ...STARTER_PALETTES.flatMap((p) => p.colors)].map(
    ([name, rgb]) => ({
      id: libId(name),
      notecard: { name },
      rgb,
      source: credit(name),
      revision: 1,
    }),
  );
  const blocks = STARTER_BLOCKS.map((b): SeamBlock => {
    const size: [number, number] = b.shape
      ? shapeSize(b.shape, 'leg', b.size ?? 4)
      : (b.dims ?? [b.size ?? 10, b.size ?? 10]);
    const nodes: { id: string; x: number; y: number }[] = [];
    const node = ([x, y]: P) => {
      const id = `n${nodes.length + 1}`;
      nodes.push({ id, x, y });
      return id;
    };
    const segments: Segment[] = b.seams.map((sm, i) =>
      sm.length === 3
        ? { id: `s${i + 1}`, kind: 'arc', from: node(sm[0]), to: node(sm[1]), sweep: sm[2] }
        : { id: `s${i + 1}`, kind: 'line', from: node(sm[0]), to: node(sm[1]) },
    );
    const drawing = { nodes, segments };
    const patches = deriveSeamPatches(drawing, size, b.shape).patches.map((p, i) => ({
      id: `p${i + 1}`,
      path: p.path,
    }));
    const fills: Record<
      string,
      { color: string } | { data: { n: number }; under: { color: string } }
    > = {};
    for (const p of patches) {
      const poly = pathPolygon(p.path, size);
      const hit = b.points.find(([px, py]) => pointInPolygon([px, py], poly));
      const color = { color: colors[hit ? hit[2] : b.base]!.id };
      const day = b.days?.find(([px, py]) => pointInPolygon([px, py], poly));
      fills[p.id] = day
        ? { data: { n: day[2], ...(day[3] ? { slot: day[3] } : {}) }, under: color }
        : color;
    }
    const block: SeamBlock = {
      id: libId(FORMER[b.name] ?? b.name),
      kind: 'seam',
      size,
      ...(b.shape ? { shape: b.shape } : {}),
      notecard: { name: b.name },
      source: credit(b.name),
      revision: 1,
      ...(b.data ? { data: { kind: b.data } } : {}),
      drawing,
      patches,
      colorings: [
        { id: 'k1', name: 'Basic colors', fills },
        // One coloring per themed palette: the basic colors swapped for that palette's.
        ...STARTER_PALETTES.flatMap((pal, i) => {
          const swap = new Map(
            (PALETTE_COLORINGS[b.name]?.[i] ?? '')
              .split(',')
              .filter(Boolean)
              .map((kv) => kv.split('=').map(libId) as [string, string]),
          );
          return swap.size
            ? [
                {
                  id: `k${i + 2}`,
                  name: pal.name,
                  fills: Object.fromEntries(
                    Object.entries(fills).map(([p, f]) => [
                      p,
                      'data' in f ? f : { color: swap.get(f.color) ?? f.color },
                    ]),
                  ),
                },
              ]
            : [];
        }),
      ],
    };
    return block;
  });
  // Month data block variants (spec 025): each folds into its block, its ids prefixed so they stay
  // apart from the block's own, its fills added to the block's colorings.
  STARTER_BLOCKS.forEach((b, i) => {
    if (!b.variantOf) return;
    const [name, days] = b.variantOf;
    const into = blocks.find((x) => x.notecard.name === name)!;
    const v = blocks[i]!;
    const p = (id: string) => `v${days}${id}`;
    into.data!.variants = [
      ...(into.data!.variants ?? []),
      {
        days,
        drawing: {
          nodes: v.drawing.nodes.map((n) => ({ ...n, id: p(n.id) })),
          segments: v.drawing.segments.map((sg) => ({
            ...sg,
            id: p(sg.id),
            from: p(sg.from),
            to: p(sg.to),
          })),
        },
        patches: v.patches.map((x) => ({ ...x, id: p(x.id) })),
      },
    ];
    for (const c of into.colorings) {
      const from = v.colorings.find((x) => x.id === c.id) ?? v.colorings[0]!;
      for (const [k, f] of Object.entries(from.fills)) c.fills[p(k)] = f;
    }
  });
  return { colors, blocks: blocks.filter((_, i) => !STARTER_BLOCKS[i]!.variantOf) };
}

/** The built-in library with content versions (computed once at startup). */
export async function builtinLibrary(): Promise<BuiltinItems> {
  const epp = eppStarters();
  const items: BuiltinItems = { ...builtinItems(), eppShapes: epp.shapes, rosettes: epp.rosettes };
  for (const x of [...items.colors, ...items.blocks]) x.version = await contentVersion(x, 'in');
  // The category isn't part of the design.
  for (const x of epp.shapes) x.version = await contentVersion({ ...x, category: undefined }, 'in');
  for (const x of epp.rosettes) x.version = await contentVersion(x, 'in');
  return items;
}

/** Built-in categories, two levels ("Parent/Child"); parents listed before their children. */
const STARTER_CATEGORIES = [
  'Basics',
  'Medallions',
  'Strips',
  'Strips/Log Cabin',
  'Strips/Strips',
  'N-Patch',
  'N-Patch/Four-patch',
  'N-Patch/Five-patch',
  'N-Patch/Seven-patch',
  'N-Patch/Nine-patch',
  'Mosaics',
  'Images',
  'Images/Flowers',
  'Images/Plants',
  'Images/Animals',
  'Stars',
  'Stars/Four-point stars',
  'Stars/Eight-point stars',
  'Curves',
  'Symbols',
  'Symbols/Letters',
  'Symbols/Numbers',
  'Data',
  'Data/Months',
  'Data/Weeks',
  'Data/Days',
  ...EPP_CATEGORIES,
];
const catId = (path: string) =>
  `rrquilts.category.${path
    .toLowerCase()
    .replace(/[^a-z0-9/]+/g, '-')
    .replace('/', '.')}`;

/** The built-in library as a library document (its colors as one collection, "Basic colors"). */
export function builtinDoc(items: BuiltinItems): LibraryDoc {
  return {
    format: LIBRARY_FORMAT,
    version: LIBRARY_VERSION,
    units: 'in',
    kind: 'pack',
    id: LIBRARY_ID,
    revision: 1,
    name: STARTER_LIBRARY.name,
    author: { name: STARTER_LIBRARY.author },
    license: STARTER_LIBRARY.license,
    categories: STARTER_CATEGORIES.map((path) => {
      const [top, sub] = path.split('/');
      return sub
        ? { id: catId(path), name: sub, parent: catId(top!) }
        : { id: catId(path), name: top! };
    }),
    items: [
      ...items.blocks.map((data) => ({
        type: 'block' as const,
        // By name: month variants fold into their block, so the lists don't line up.
        category: catId(STARTER_BLOCKS.find((b) => b.name === data.notecard.name)!.category),
        data,
      })),
      ...[{ name: 'Basic colors', colors: STARTER_COLORS }, ...STARTER_PALETTES].map((p) => ({
        type: 'colors' as const,
        data: {
          id: `rrquilts.${p.name.toLowerCase().replace(/ /g, '-')}`,
          notecard: { name: p.name },
          author: STARTER_LIBRARY.author,
          license: STARTER_LIBRARY.license,
          colors: p.colors.map(([name]) => items.colors.find((c) => c.notecard.name === name)!),
        },
      })),
      ...(items.eppShapes ?? []).map(({ category, ...data }) => ({
        type: 'epp-shape' as const,
        category: catId(`EPP/${category}`),
        data,
      })),
      ...(items.rosettes ?? []).map((data) => ({
        type: 'rosette' as const,
        category: catId('EPP/Rosettes'),
        data,
      })),
    ],
  };
}

/** Embed the whole built-in library into a project, converted to its units (tests, samples). */
export function addStarterContent(doc: RrqDoc): RrqDoc {
  const items = builtinItems();
  const k = doc.units === 'cm' ? 2.54 : 1;
  return produce(doc, (d) => {
    d.project.palette.colors.push(...items.colors);
    d.project.blocks.push(
      ...items.blocks.map((b) => ({
        ...b,
        size: [b.size[0] * k, b.size[1] * k] as [number, number],
      })),
    );
  });
}

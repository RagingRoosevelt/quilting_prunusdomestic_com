// Printing a template bigger than a page across sheets ("poster" printing, spec 059; FPP sections
// first): the page grid at a chosen place, sheets with none of the template dropped, the place
// that takes the fewest sheets, and where registration marks go at the joins.
import type { PosterPrint } from '../schema/block';
import type { Units } from '../schema/project';
import type { Pt } from '../geometry/path';

export type PosterAids = Omit<PosterPrint, 'offsets'>;

export const posterDefaults = (units: Units): PosterAids => ({
  join: 'overlap',
  overlap: units === 'in' ? 0.5 : 1.25,
  shade: true,
  trim: false,
  marks: ['crosshair'],
  labels: true,
  scale: true,
});

export interface PosterSheet {
  row: number;
  col: number;
  /** Row letter and column number: A1, A2, B1… */
  name: string;
  /** Its top-left corner, in the template's coordinates. */
  x: number;
  y: number;
}

export interface PosterGrid {
  /** From one sheet's corner to the next one's (a page less the overlap). */
  step: [number, number];
  /** How much neighbouring sheets share (0 when trimmed and butted). */
  overlap: number;
  rows: number;
  cols: number;
  /** The sheets with some of the template on them, in reading order. */
  sheets: PosterSheet[];
}

const rowName = (i: number): string =>
  i < 26 ? String.fromCharCode(65 + i) : rowName(Math.floor(i / 26) - 1) + rowName(i % 26);

/**
 * The page grid for a template `w` × `h` (its outline `poly`, from 0, 0) on `page`-sized sheets,
 * the template's corner `offset` into the first sheet (0 up to a step each way).
 */
export function posterGrid(
  poly: Pt[],
  w: number,
  h: number,
  page: [number, number],
  join: PosterAids['join'],
  overlapWidth: number,
  offset: [number, number] = [0, 0],
): PosterGrid {
  const overlap = join === 'overlap' ? Math.min(overlapWidth, page[0] / 2, page[1] / 2) : 0;
  const step: [number, number] = [page[0] - overlap, page[1] - overlap];
  const [ox, oy] = offset;
  const cols = Math.max(1, Math.ceil((ox + w - overlap) / step[0] - 1e-9));
  const rows = Math.max(1, Math.ceil((oy + h - overlap) / step[1] - 1e-9));
  const sheets: PosterSheet[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = c * step[0] - ox,
        y = r * step[1] - oy;
      if (touches(poly, x, y, page[0], page[1]))
        sheets.push({ row: r, col: c, name: `${rowName(r)}${c + 1}`, x, y });
    }
  return { step, overlap, rows, cols, sheets };
}

/** Does the polygon reach into the rectangle? */
function touches(poly: Pt[], x: number, y: number, w: number, h: number): boolean {
  const inRect = ([px, py]: Pt) => px > x && px < x + w && py > y && py < y + h;
  if (poly.some(inRect)) return true;
  const corners: Pt[] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  if (corners.some((p) => inside(p, poly))) return true;
  // An edge across the rectangle (both ends outside it).
  return poly.some((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    return corners.some((c, j) => crosses(a, b, c, corners[(j + 1) % 4]!));
  });
}

function inside(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function crosses(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

/** The offset that puts the template in the middle of the fewest rows and columns it can take. */
export function centredOffset(
  poly: Pt[],
  w: number,
  h: number,
  page: [number, number],
  join: PosterAids['join'],
  overlapWidth: number,
): [number, number] {
  const g = posterGrid(poly, w, h, page, join, overlapWidth);
  const W = g.cols * g.step[0] + g.overlap,
    H = g.rows * g.step[1] + g.overlap;
  return [Math.max(0, (W - w) / 2), Math.max(0, (H - h) / 2)];
}

/**
 * The offset that takes the fewest sheets; among those, the one keeping the joins furthest from
 * the template's corners (`points`), which are hard to match across a join.
 */
export function fewestSheets(
  poly: Pt[],
  w: number,
  h: number,
  page: [number, number],
  join: PosterAids['join'],
  overlapWidth: number,
  points: Pt[] = poly,
): [number, number] {
  const n = 24;
  const first = posterGrid(poly, w, h, page, join, overlapWidth);
  const [sx, sy] = first.step;
  let best: { off: [number, number]; count: number; room: number } | null = null;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const off: [number, number] = [(sx * i) / n, (sy * j) / n];
      const g = posterGrid(poly, w, h, page, join, overlapWidth, off);
      const count = g.sheets.length;
      if (best && count > best.count) continue;
      // Distance from each corner to the nearest join line.
      const xs = Array.from({ length: g.cols - 1 }, (_, c) => (c + 1) * sx - off[0]);
      const ys = Array.from({ length: g.rows - 1 }, (_, r) => (r + 1) * sy - off[1]);
      const room = Math.min(
        Infinity,
        ...points.flatMap(([px, py]) => [
          ...xs.map((x) => Math.abs(px - x)),
          ...ys.map((y) => Math.abs(py - y)),
        ]),
      );
      if (!best || count < best.count || room > best.room + 1e-9) best = { off, count, room };
    }
  return best!.off;
}

/**
 * Where a template goes when it has no saved place: centred, unless the fewest-sheets place takes
 * fewer sheets.
 */
export function defaultOffset(
  poly: Pt[],
  w: number,
  h: number,
  page: [number, number],
  join: PosterAids['join'],
  overlapWidth: number,
  points: Pt[] = poly,
): [number, number] {
  const mid = centredOffset(poly, w, h, page, join, overlapWidth);
  const few = fewestSheets(poly, w, h, page, join, overlapWidth, points);
  const count = (off: [number, number]) =>
    posterGrid(poly, w, h, page, join, overlapWidth, off).sheets.length;
  return count(few) < count(mid) ? few : mid;
}

/**
 * Registration marks along the joins, in the template's coordinates: on the middle of each overlap
 * (or on the cut, trimmed and butted), at a quarter and three quarters of each sheet's side,
 * moved off any of the template's `lines` (they must not cover them) or left out.
 */
export function joinMarks(
  g: PosterGrid,
  page: [number, number],
  lines: [Pt, Pt][],
  clear: number,
): Pt[] {
  const near = (p: Pt) =>
    lines.some(([a, b]) => {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(
        0,
        Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
      );
      return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) < clear;
    });
  const has = (r: number, c: number) => g.sheets.some((s) => s.row === r && s.col === c);
  const out: Pt[] = [];
  const place = (cands: Pt[]) => {
    const ok = cands.find((p) => !near(p));
    if (ok) out.push(ok);
  };
  for (const s of g.sheets) {
    // The join to the right: a vertical line.
    if (has(s.row, s.col + 1)) {
      const x = s.x + page[0] - g.overlap / 2;
      for (const f of [0.25, 0.75])
        place([0, 0.08, -0.08, 0.16, -0.16].map((d): Pt => [x, s.y + page[1] * (f + d)]));
    }
    // The join below: a level line.
    if (has(s.row + 1, s.col)) {
      const y = s.y + page[1] - g.overlap / 2;
      for (const f of [0.25, 0.75])
        place([0, 0.08, -0.08, 0.16, -0.16].map((d): Pt => [s.x + page[0] * (f + d), y]));
    }
  }
  return out;
}

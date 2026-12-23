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
  /** A group's neighbouring sheets that a template reaches across (`r,c|r,c`, the earlier first);
   *  absent: every neighbour is (one template). */
  links?: Set<string>;
}

/** Sheets (r, c) and (r2, c2), side by side, join: a template reaches across from one to the other. */
export function joined(g: PosterGrid, r: number, c: number, r2: number, c2: number): boolean {
  if (!g.sheets.some((s) => s.row === r2 && s.col === c2)) return false;
  if (!g.links) return true;
  const [a, b] = [cellKey(r, c), cellKey(r2, c2)];
  return g.links.has(r < r2 || (r === r2 && c < c2) ? `${a}|${b}` : `${b}|${a}`);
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
  const out: Pt[] = [];
  const place = (cands: Pt[]) => {
    const ok = cands.find((p) => !near(p));
    if (ok) out.push(ok);
  };
  for (const s of g.sheets) {
    // The join to the right: a vertical line.
    if (joined(g, s.row, s.col, s.row, s.col + 1)) {
      const x = s.x + page[0] - g.overlap / 2;
      for (const f of [0.25, 0.75])
        place([0, 0.08, -0.08, 0.16, -0.16].map((d): Pt => [x, s.y + page[1] * (f + d)]));
    }
    // The join below: a level line.
    if (joined(g, s.row, s.col, s.row + 1, s.col)) {
      const y = s.y + page[1] - g.overlap / 2;
      for (const f of [0.25, 0.75])
        place([0, 0.08, -0.08, 0.16, -0.16].map((d): Pt => [s.x + page[0] * (f + d), y]));
    }
  }
  return out;
}

/** A template in a multi-page group: its outline (from 0, 0), size, and corners kept off joins. */
export interface GroupPiece {
  key: string;
  poly: Pt[];
  w: number;
  h: number;
  points?: Pt[];
}

const cellKey = (r: number, c: number) => `${r},${c}`;
const moved = (poly: Pt[], [x, y]: [number, number]): Pt[] =>
  poly.map(([px, py]): Pt => [px + x, py + y]);

/** The grid cells (sheets) a placed outline reaches into: sheet (r, c) starts at c × step, r × step. */
function cellsAt(poly: Pt[], page: [number, number], step: [number, number]): Set<string> {
  const xs = poly.map((p) => p[0]),
    ys = poly.map((p) => p[1]);
  const out = new Set<string>();
  const c0 = Math.max(0, Math.floor((Math.min(...xs) - page[0]) / step[0])),
    c1 = Math.floor(Math.max(...xs) / step[0]);
  const r0 = Math.max(0, Math.floor((Math.min(...ys) - page[1]) / step[1])),
    r1 = Math.floor(Math.max(...ys) / step[1]);
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++)
      if (touches(poly, c * step[0], r * step[1], page[0], page[1])) out.add(cellKey(r, c));
  return out;
}

/** Two outlines apart by at least `gap` (neither inside the other, no edges crossing). */
function clear(a: Pt[], b: Pt[], gap: number): boolean {
  const ab = (p: Pt[], q: Pt[]) =>
    p.some((x) => inside(x, q)) ||
    p.some((x, i) => {
      const y = p[(i + 1) % p.length]!;
      return q.some((u, j) => crosses(x, y, u, q[(j + 1) % q.length]!));
    });
  if (ab(a, b) || ab(b, a)) return false;
  const near = (p: Pt[], q: Pt[]) =>
    p.some(([x, y]) =>
      q.some((u, j) => {
        const v = q[(j + 1) % q.length]!;
        const [dx, dy] = [v[0] - u[0], v[1] - u[1]];
        const t = Math.max(
          0,
          Math.min(1, ((x - u[0]) * dx + (y - u[1]) * dy) / (dx * dx + dy * dy || 1)),
        );
        return Math.hypot(x - u[0] - t * dx, y - u[1] - t * dy) < gap;
      }),
    );
  return !near(a, b) && !near(b, a);
}

/**
 * Where each template of a multi-page group goes on one shared page grid (positions of their
 * corners; sheet (r, c) starts at c × step, r × step). Saved places are kept, overlapping or not
 * (`overlaps` tells). The rest go biggest first (most sheets on their own): each into sheets
 * already used, clear of the others by `gap`, when it fits there without adding a sheet; else on
 * sheets of its own, to the right of the rest.
 */
export function groupLayout(
  pieces: GroupPiece[],
  page: [number, number],
  join: PosterAids['join'],
  overlapWidth: number,
  gap: number,
  saved: (key: string) => [number, number] | undefined,
): Map<string, [number, number]> {
  // The first template on new sheets goes at its own place, or at the top or bottom of the same
  // sheets (leaving the rest room in one band): whichever takes the fewest sheets in all.
  let best: { at: Map<string, [number, number]>; n: number } | null = null;
  for (const anchor of ['own', 'top', 'bottom'] as const) {
    const at = layoutWith(pieces, page, join, overlapWidth, gap, saved, anchor);
    const n = groupGrid(pieces, at, page, join, overlapWidth).sheets.length;
    if (!best || n < best.n) best = { at, n };
  }
  return best!.at;
}

function layoutWith(
  pieces: GroupPiece[],
  page: [number, number],
  join: PosterAids['join'],
  overlapWidth: number,
  gap: number,
  saved: (key: string) => [number, number] | undefined,
  anchor: 'own' | 'top' | 'bottom',
): Map<string, [number, number]> {
  const step = posterGrid([], 0, 0, page, join, overlapWidth).step;
  const own = new Map(
    pieces.map((p) => {
      const off = defaultOffset(p.poly, p.w, p.h, page, join, overlapWidth, p.points);
      const g = posterGrid(p.poly, p.w, p.h, page, join, overlapWidth, off);
      // Top or bottom of the same rows of sheets, when that takes no more of them.
      const y =
        anchor === 'top'
          ? gap
          : anchor === 'bottom'
            ? g.rows * g.step[1] + g.overlap - p.h - gap
            : off[1];
      const to: [number, number] = [off[0], Math.max(0, Math.min(g.step[1], y))];
      const same =
        posterGrid(p.poly, p.w, p.h, page, join, overlapWidth, to).sheets.length <= g.sheets.length;
      return [p.key, { off: same ? to : off, n: g.sheets.length }];
    }),
  );
  const used = new Set<string>();
  const placed: Pt[][] = [];
  const out = new Map<string, [number, number]>();
  const put = (p: GroupPiece, at: [number, number]) => {
    const poly = moved(p.poly, at);
    for (const c of cellsAt(poly, page, step)) used.add(c);
    placed.push(poly);
    out.set(p.key, at);
  };
  const free = (poly: Pt[]) => placed.every((q) => clear(poly, q, gap));
  const rest: GroupPiece[] = [];
  for (const p of pieces) {
    const at = saved(p.key);
    if (at && at[0] >= 0 && at[1] >= 0) put(p, at);
    else rest.push(p);
  }
  rest.sort((a, b) => own.get(b.key)!.n - own.get(a.key)!.n);
  for (const p of rest) {
    const cells = [...used].map((k) => k.split(',').map(Number) as [number, number]);
    let at: [number, number] | null = null;
    if (cells.length) {
      const [r0, r1] = [Math.min(...cells.map((x) => x[0])), Math.max(...cells.map((x) => x[0]))];
      const [c0, c1] = [Math.min(...cells.map((x) => x[1])), Math.max(...cells.map((x) => x[1]))];
      const n = 16;
      const [dx, dy] = [step[0] / n, step[1] / n];
      search: for (let y = r0 * step[1]; y + p.h <= r1 * step[1] + page[1] + 1e-9; y += dy)
        for (let x = c0 * step[0]; x + p.w <= c1 * step[0] + page[0] + 1e-9; x += dx) {
          const poly = moved(p.poly, [x, y]);
          if ([...cellsAt(poly, page, step)].every((c) => used.has(c)) && free(poly)) {
            at = [x, y];
            break search;
          }
        }
      // Sheets of its own, in the rows right under the rest (a row further if it would touch
      // them): the group grows down, never wider than its widest template needs (owner, 2026-12-18).
      const off = own.get(p.key)!.off;
      if (!at) {
        at = [c0 * step[0] + off[0], (r1 + 1) * step[1] + off[1]];
        if (!free(moved(p.poly, at))) at = [at[0], at[1] + step[1]];
      }
    }
    put(p, at ?? own.get(p.key)!.off);
  }
  return out;
}

/** Do any of the placed templates overlap (or touch)? */
export function overlaps(pieces: GroupPiece[], at: Map<string, [number, number]>): boolean {
  const polys = pieces.map((p) => moved(p.poly, at.get(p.key) ?? [0, 0]));
  return polys.some((a, i) => polys.slice(i + 1).some((b) => !clear(a, b, 1e-9)));
}

/**
 * The sheets a group's templates (placed at `at`) print on: each group of touching sheets in turn
 * (the one holding the first template first), row by row; named by row and column within it.
 */
export function groupGrid(
  pieces: GroupPiece[],
  at: Map<string, [number, number]>,
  page: [number, number],
  join: PosterAids['join'],
  overlapWidth: number,
): PosterGrid {
  const base = posterGrid([], 0, 0, page, join, overlapWidth);
  const { step } = base;
  const used: string[] = [];
  const links = new Set<string>();
  for (const p of pieces) {
    const cells = cellsAt(moved(p.poly, at.get(p.key) ?? [0, 0]), page, step);
    for (const c of cells) {
      if (!used.includes(c)) used.push(c);
      // This template's own sheets join where they sit side by side.
      const [r, k] = c.split(',').map(Number) as [number, number];
      for (const n of [cellKey(r, k + 1), cellKey(r + 1, k)])
        if (cells.has(n)) links.add(`${c}|${n}`);
    }
  }
  const set = new Set(used);
  const seen = new Set<string>();
  const sheets: PosterSheet[] = [];
  for (const start of used) {
    if (seen.has(start)) continue;
    const part: [number, number][] = [];
    const queue = [start];
    seen.add(start);
    while (queue.length) {
      const [r, c] = queue.shift()!.split(',').map(Number) as [number, number];
      part.push([r, c]);
      for (const [nr, nc] of [
        [r - 1, c],
        [r + 1, c],
        [r, c - 1],
        [r, c + 1],
      ] as const) {
        const k = cellKey(nr, nc);
        if (set.has(k) && !seen.has(k)) {
          seen.add(k);
          queue.push(k);
        }
      }
    }
    part.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const [r0, c0] = [Math.min(...part.map((x) => x[0])), Math.min(...part.map((x) => x[1]))];
    for (const [r, c] of part)
      sheets.push({
        row: r,
        col: c,
        name: `${rowName(r - r0)}${c - c0 + 1}`,
        x: c * step[0],
        y: r * step[1],
      });
  }
  const rows = Math.max(0, ...sheets.map((s) => s.row + 1));
  const cols = Math.max(0, ...sheets.map((s) => s.col + 1));
  return { step, overlap: base.overlap, rows, cols, sheets, links };
}

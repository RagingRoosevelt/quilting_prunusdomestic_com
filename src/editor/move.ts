// Moving and turning a selection of block spaces in a Straight Set quilt (owner, 2026-12-17; spec
// 052): spaces are cells `b:r<row>c<col>`; a block's cells are its space and, spanning k × k
// (spec 057), the ones it covers. Blocks landing off the quilt are dropped; blocks under where the
// selection lands are replaced.
import { produce, type Draft } from 'immer';
import type { Quilt } from '@/model/schema/quilt';
import type { BlockShape } from '@/model/blocks/shape';
import type { M } from '@/model/geometry/affine';
import { pruneColorings, quiltMirror } from './actions';

type Cell = [r: number, c: number];

/**
 * A data quilt's placements (`data.places`, by space) follow their blocks (owner, 2026-12-18): a
 * moved block keeps its day; a dropped one's placement goes; one replaced loses its.
 */
function carryPlaces(q: Draft<Quilt>, moves: readonly (readonly [string, string | null])[]) {
  if (!q.data?.places.length) return;
  const to = new Map(moves);
  const taken = new Set(moves.flatMap(([, t]) => (t ? [t] : [])));
  q.data.places = q.data.places.flatMap((p) => {
    if (to.has(p.space)) {
      const t = to.get(p.space);
      return t ? [{ ...p, space: t }] : [];
    }
    return taken.has(p.space) ? [] : [p];
  });
}
// Rows and columns may be negative on a shaped quilt (spec 055).
const ID = /^b:r(-?\d+)c(-?\d+)$/;
export const cellOf = (id: string): Cell | null => {
  const m = ID.exec(id);
  return m ? [Number(m[1]), Number(m[2])] : null;
};
const idOf = ([r, c]: Cell) => `b:r${r}c${c}`;
const cellsOf = ([r, c]: Cell, k: number): Cell[] =>
  Array.from({ length: k * k }, (_, i) => [r + Math.floor(i / k), c + (i % k)]);

type Content = Quilt['layers'][0]['slots'][string];
interface Placed {
  at: Cell;
  content: Content;
  /** Where it came from (its placement follows it). */
  from: string;
}

/**
 * Put `moving` (taken off the quilt) back at their new places; any that don't fit in `grid` are
 * dropped, and whatever else covers a cell they land on is removed. Returns the landed ids.
 */
function land(
  q: { layers: Quilt['layers']; colorings: Quilt['colorings'] },
  moving: Placed[],
  grid: ReadonlySet<string>,
): string[] {
  const slots = q.layers[0].slots;
  const landed: string[] = [];
  const moves: [string, string | null][] = [];
  for (const m of moving) {
    const k = m.content.span ?? 1;
    const cells = cellsOf(m.at, k).map(idOf);
    if (!cells.every((id) => grid.has(id))) {
      moves.push([m.from, null]);
      continue;
    }
    moves.push([m.from, idOf(m.at)]);
    const under = new Set(cells);
    for (const [id, c] of Object.entries(slots)) {
      const at = cellOf(id);
      if (at && cellsOf(at, c.span ?? 1).some((x) => under.has(idOf(x)))) delete slots[id];
    }
    slots[idOf(m.at)] = m.content;
    landed.push(idOf(m.at));
  }
  carryPlaces(q as Draft<Quilt>, moves);
  pruneColorings(q);
  return landed;
}

/** Take the selected blocks off the quilt (their contents, by cell). */
function take(slots: Record<string, Content>, ids: readonly string[]): Placed[] {
  const out: Placed[] = [];
  for (const id of ids) {
    const at = cellOf(id);
    const content = slots[id];
    if (!at || !content) continue;
    out.push({ at, content: { ...content }, from: id }); // its fields are plain values
    delete slots[id];
  }
  return out;
}

/** Move the selected blocks `dr` rows and `dc` columns. `grid`: the quilt's block-space ids. */
export function moveSpaces(
  quilt: Quilt,
  ids: readonly string[],
  [dr, dc]: [number, number],
  grid: ReadonlySet<string>,
): { quilt: Quilt; ids: string[] } {
  let landed: string[] = [];
  const next = produce(quilt, (q) => {
    const moving = take(q.layers[0].slots, ids).map((m) => ({
      ...m,
      at: [m.at[0] + dr, m.at[1] + dc] as Cell,
    }));
    landed = land(q, moving, grid);
  });
  return { quilt: next, ids: landed };
}

/**
 * Turn the selection in place: a quarter turn clockwise when its box of spaces is square and the
 * blocks are (the box keeps its shape), else a half turn. Each block turns with it.
 */
export function turnSpaces(
  quilt: Quilt,
  ids: readonly string[],
  grid: ReadonlySet<string>,
  squareBlocks: boolean,
): { quilt: Quilt; ids: string[]; quarter: boolean } {
  const slots = quilt.layers[0].slots;
  const boxes = ids.flatMap((id) => {
    const at = cellOf(id);
    return at ? [{ at, k: slots[id]?.span ?? 1 }] : [];
  });
  if (!boxes.length) return { quilt, ids: [...ids], quarter: false };
  const r0 = Math.min(...boxes.map((b) => b.at[0])),
    c0 = Math.min(...boxes.map((b) => b.at[1])),
    r1 = Math.max(...boxes.map((b) => b.at[0] + b.k - 1)),
    c1 = Math.max(...boxes.map((b) => b.at[1] + b.k - 1));
  const quarter = squareBlocks && r1 - r0 === c1 - c0;
  let landed: string[] = [];
  const next = produce(quilt, (q) => {
    const moving = take(q.layers[0].slots, ids).map(({ at: [r, c], content }) => {
      const k = content.span ?? 1;
      // The block's new top-left cell: its covered square turned about the selection's box.
      const at: Cell = quarter
        ? [r0 + (c - c0), c0 + (r1 - r0) - (r + k - 1 - r0)]
        : [r0 + r1 - (r + k - 1), c0 + c1 - (c + k - 1)];
      const turned = {
        ...content,
        rotation: ((content.rotation + (quarter ? 90 : 180)) % 360) as Content['rotation'],
      };
      return { at, content: turned, from: idOf([r, c]) };
    });
    landed = land(q, moving, grid);
  });
  return { quilt: next, ids: landed, quarter };
}

// --- Any layout (owner, 2026-12-18): spaces by where they sit, not by row and column. ---

type Pt2 = [number, number];
/** A block space as moving sees it: its middle, its unit square's axes, and its shape. */
export interface Space {
  id: string;
  m: Pt2;
  /** The space's linear map [a, b, c, d]: the same in two spaces = same size and facing. */
  lin: [number, number, number, number];
  shape: string;
}
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
/** Spaces a block can go between unchanged: same shape, size and facing. */
function alike(a: Space, b: Space): boolean {
  const tol = 1e-3 * Math.max(...a.lin.map(Math.abs));
  return a.shape === b.shape && a.lin.every((x, i) => near(x, b.lin[i]!, tol));
}
/** How close a middle has to be to count as that space's. */
const reach = (s: Space) =>
  0.25 * Math.min(Math.hypot(s.lin[0], s.lin[1]), Math.hypot(s.lin[2], s.lin[3]));

/** The step (a whole number of spaces) from `anchor` nearest `delta`; [0, 0] when none is nearer. */
export function snapStep(spaces: readonly Space[], anchor: string, delta: Pt2): Pt2 {
  const a = spaces.find((s) => s.id === anchor);
  if (!a) return [0, 0];
  let best: Pt2 = [0, 0];
  let d = Math.hypot(delta[0], delta[1]);
  for (const t of spaces) {
    if (!alike(a, t)) continue;
    const v: Pt2 = [t.m[0] - a.m[0], t.m[1] - a.m[1]];
    const e = Math.hypot(v[0] - delta[0], v[1] - delta[1]);
    if (e < d) [best, d] = [v, e];
  }
  return best;
}

/** The shortest step from `anchor` toward `dir` (within 35°); null when there is none. */
export function stepToward(spaces: readonly Space[], anchor: string, dir: Pt2): Pt2 | null {
  const a = spaces.find((s) => s.id === anchor);
  if (!a) return null;
  let best: Pt2 | null = null;
  let score = Infinity;
  for (const t of spaces) {
    if (t.id === a.id || !alike(a, t)) continue;
    const v: Pt2 = [t.m[0] - a.m[0], t.m[1] - a.m[1]];
    const len = Math.hypot(v[0], v[1]);
    const cos = (v[0] * dir[0] + v[1] * dir[1]) / (len * Math.hypot(dir[0], dir[1]));
    if (cos < Math.cos((35 * Math.PI) / 180)) continue;
    const sc = len * (2 - cos);
    if (sc < score) [best, score] = [v, sc];
  }
  return best;
}

/**
 * Move or turn the selected blocks: each lands on the space alike its own (or, turning, any of its
 * shape) whose middle is where `to` puts its middle; none there: dropped. Blocks there are
 * replaced. `turn`: degrees added to each block's own turn.
 */
function relocate(
  quilt: Quilt,
  ids: readonly string[],
  spaces: readonly Space[],
  to: (s: Space) => Pt2,
  turn: number,
  /** Flipping: set each block's turn and flip for the space it lands in (any facing). */
  edit?: (c: Content, from: Space, to: Space) => void,
): { quilt: Quilt; ids: string[] } {
  const by = new Map(spaces.map((s) => [s.id, s]));
  const plan: { from: string; to: string | null; turn: number }[] = ids.flatMap((id) => {
    const s = by.get(id);
    if (!s) return [];
    const p = to(s);
    const t = spaces.find(
      (x) =>
        (turn || edit ? x.shape === s.shape : alike(s, x)) &&
        Math.hypot(x.m[0] - p[0], x.m[1] - p[1]) <= reach(s),
    );
    // A space facing another way (a triangle pointing down) already turns the block by as much.
    return [{ from: id, to: t?.id ?? null, turn: t ? turn - facing(t) + facing(s) : 0 }];
  });
  const landed: string[] = [];
  const next = produce(quilt, (q) => {
    const slots = q.layers[0].slots;
    const moving = plan.flatMap(({ from, to: t, turn: dt }) => {
      const c = slots[from];
      delete slots[from];
      return c && t ? [{ from, t, c: { ...c }, dt }] : [];
    });
    for (const { from, t, c, dt } of moving) {
      if (dt) c.rotation = turned(c.rotation, dt);
      if (edit) edit(c, by.get(from)!, by.get(t)!);
      slots[t] = c;
      landed.push(t);
    }
    carryPlaces(
      q,
      plan.map((x) => [x.from, x.to] as const),
    );
    pruneColorings(q);
  });
  return { quilt: next, ids: landed };
}

/** Which way a space faces: its first axis's angle on screen, degrees. */
const facing = (s: Space) => (Math.atan2(s.lin[1], s.lin[0]) * 180) / Math.PI;
const TURNS = [0, 60, 90, 120, 180, 240, 270, 300] as const;
/** A block's turn plus `by` degrees, as the nearest turn a block can take. */
function turned(r: number, by: number): Content['rotation'] {
  const want = (((r + by) % 360) + 360) % 360;
  const gap = (t: number) => Math.min(Math.abs(t - want), 360 - Math.abs(t - want));
  return TURNS.reduce((a, t) => (gap(t) < gap(a) ? t : a));
}

/**
 * Flip the selection as a group across its middle (`h`: left↔right, `v`: top↕bottom): each block
 * lands on the mirrored space of its shape and is mirrored there. `shapeOf` gives a block's shape.
 */
export function flipBy(
  quilt: Quilt,
  ids: readonly string[],
  spaces: readonly Space[],
  axis: 'h' | 'v',
  shapeOf: (block: string) => BlockShape | undefined,
): { quilt: Quilt; ids: string[] } | null {
  const sel = spaces.filter((s) => ids.includes(s.id));
  if (!sel.length) return null;
  const xs = sel.map((s) => s.m[0]),
    ys = sel.map((s) => s.m[1]);
  const c: Pt2 = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const lin = (s: Space): M => [...s.lin, 0, 0];
  return relocate(
    quilt,
    ids,
    spaces,
    (s) => (axis === 'h' ? [2 * c[0] - s.m[0], s.m[1]] : [s.m[0], 2 * c[1] - s.m[1]]),
    0,
    (content, from, to) => {
      const o = quiltMirror(content, axis, lin(from), shapeOf(content.block), lin(to));
      if (o) Object.assign(content, o);
      else content.flip = !content.flip;
    },
  );
}

/** Move the selected blocks by `v` (quilt units, a step between spaces). */
export function moveBy(quilt: Quilt, ids: readonly string[], v: Pt2, spaces: readonly Space[]) {
  if (!v[0] && !v[1]) return { quilt, ids: [...ids] };
  return relocate(quilt, ids, spaces, (s) => [s.m[0] + v[0], s.m[1] + v[1]], 0);
}

/**
 * Turn the selection about its middle: a quarter turn clockwise when every block lands on a space
 * that way (square spaces only), else a half turn (any shape: diamonds, triangles, hexagons).
 */
export function turnBy(
  quilt: Quilt,
  ids: readonly string[],
  spaces: readonly Space[],
): { quilt: Quilt; ids: string[]; quarter: boolean } | null {
  const sel = spaces.filter((s) => ids.includes(s.id));
  if (!sel.length) return null;
  const c: Pt2 = [
    sel.reduce((n, s) => n + s.m[0], 0) / sel.length,
    sel.reduce((n, s) => n + s.m[1], 0) / sel.length,
  ];
  const rot =
    (deg: number) =>
    (s: Space): Pt2 => {
      const r = (deg * Math.PI) / 180;
      const [x, y] = [s.m[0] - c[0], s.m[1] - c[1]];
      return [c[0] + x * Math.cos(r) - y * Math.sin(r), c[1] + x * Math.sin(r) + y * Math.cos(r)];
    };
  const fits = (deg: number) =>
    sel.every((s) => {
      const p = rot(deg)(s);
      return spaces.some(
        (x) => x.shape === s.shape && Math.hypot(x.m[0] - p[0], x.m[1] - p[1]) <= reach(s),
      );
    });
  const quarter = sel.every((s) => s.shape === 'square') && fits(90);
  const r = relocate(quilt, ids, spaces, rot(quarter ? 90 : 180), quarter ? 90 : 180);
  return { ...r, quarter };
}

// Moving and turning a selection of block spaces in a Straight Set quilt (owner, 2026-12-17; spec
// 052): spaces are cells `b:r<row>c<col>`; a block's cells are its space and, spanning k × k
// (spec 057), the ones it covers. Blocks landing off the quilt are dropped; blocks under where the
// selection lands are replaced.
import { produce } from 'immer';
import type { Quilt } from '@/model/schema/quilt';
import { pruneColorings } from './actions';

type Cell = [r: number, c: number];
const ID = /^b:r(\d+)c(\d+)$/;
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
  for (const m of moving) {
    const k = m.content.span ?? 1;
    const cells = cellsOf(m.at, k).map(idOf);
    if (!cells.every((id) => grid.has(id))) continue;
    const under = new Set(cells);
    for (const [id, c] of Object.entries(slots)) {
      const at = cellOf(id);
      if (at && cellsOf(at, c.span ?? 1).some((x) => under.has(idOf(x)))) delete slots[id];
    }
    slots[idOf(m.at)] = m.content;
    landed.push(idOf(m.at));
  }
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
    out.push({ at, content: { ...content } }); // its fields are plain values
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
      return { at, content: turned };
    });
    landed = land(q, moving, grid);
  });
  return { quilt: next, ids: landed, quarter };
}

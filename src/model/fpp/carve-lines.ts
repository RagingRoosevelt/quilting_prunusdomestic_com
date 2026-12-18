// Carve and Detail lines (owner, 2026-12-17): an FPP block keeps which of its lines were drawn in
// the Carve step (`fpp.carve`, segment ids; absent = every line, as blocks drawn before). The Carve
// step shows and edits only those; Detail shows both, told apart by color; the Sections step can
// make a section of each area the carve lines enclose.
import type { Foundation } from '../schema/block';
import { newId } from '../ids';
import { index, type FppShape, type Pt } from './sew';
import { segOf, type GLine, type Graph } from './graph';

/** The carve lines: those listed, or every line when none are. */
export function carveSet(g: Graph, carve: readonly string[] | undefined): Set<string> {
  return new Set(carve ?? g.lines.map((l) => l.id));
}

/** Distance from `p` to segment ab. */
function off(p: Pt, a: Pt, b: Pt): number {
  const ux = b[0] - a[0],
    uy = b[1] - a[1];
  const L2 = ux * ux + uy * uy;
  const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - t * ux, p[1] - a[1] - t * uy);
}
const onAny = (p: Pt, lines: [Pt, Pt][], tol: number) =>
  lines.some(([a, b]) => off(p, a, b) <= tol);

/**
 * The carve lines after an edit: those kept; lines new in this edit when it was made in the Carve
 * step; and pieces of a carve line split in either step (lying along one).
 */
export function nextCarve(
  before: Graph,
  carve: readonly string[] | undefined,
  after: Graph,
  inCarve: boolean,
  tol: number,
): string[] {
  const was = carveSet(before, carve);
  const old = new Set(before.lines.map((l) => l.id));
  const carveSegs = before.lines.filter((l) => was.has(l.id)).map((l) => segOf(before, l));
  return after.lines
    .filter((l) => {
      if (old.has(l.id)) return was.has(l.id);
      if (inCarve) return true;
      const [a, b] = segOf(after, l);
      return onAny(a, carveSegs, tol) && onAny(b, carveSegs, tol);
    })
    .map((l) => l.id);
}

/** The drawing with only its carve lines (and the nodes they and no other lines use). */
export function carveOnly(g: Graph, carve: Set<string>): Graph {
  const lines = g.lines.filter((l) => carve.has(l.id));
  const used = new Set(lines.flatMap((l) => [l.a, l.b]));
  const detail = new Set(g.lines.filter((l) => !carve.has(l.id)).flatMap((l) => [l.a, l.b]));
  const nodes = new Map([...g.nodes].filter(([id]) => used.has(id) || !detail.has(id)));
  return { ...g, nodes, lines };
}

/** A carve-only drawing edited, put back with the detail lines `full` had (those still attached). */
export function mergeCarve(full: Graph, edited: Graph, carve: Set<string>): Graph {
  const nodes = new Map(full.nodes);
  // Nodes the edit removed go (a detail line on one goes with it); moved and new ones come in.
  const shown = carveOnly(full, carve).nodes;
  for (const id of shown.keys()) if (!edited.nodes.has(id)) nodes.delete(id);
  for (const [id, p] of edited.nodes) nodes.set(id, p);
  const detail: GLine[] = full.lines.filter(
    (l) => !carve.has(l.id) && nodes.has(l.a) && nodes.has(l.b),
  );
  return { ...edited, nodes, lines: [...edited.lines, ...detail] };
}

/**
 * The patches grouped by the areas the carve lines (and the outline) enclose: patches meeting
 * along a seam that isn't a carve line share an area. Areas in reading order (top, then left).
 */
export function carveRegions(block: FppShape, carveSegs: [Pt, Pt][]): string[][] {
  const ix = index(block);
  const up = new Map(block.patches.map((p) => [p.id, p.id]));
  const find = (x: string): string => (up.get(x) === x ? x : find(up.get(x)!));
  const tol = Math.max(ix.tol, 1e-6);
  for (const p of block.patches)
    for (const q of ix.neighbors(p.id)) {
      const cut = ix
        .between(p.id, q)
        .every(([a, b]) => onAny([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], carveSegs, tol));
      if (!cut) up.set(find(p.id), find(q));
    }
  const groups = new Map<string, string[]>();
  for (const p of block.patches) {
    const r = find(p.id);
    groups.set(r, [...(groups.get(r) ?? []), p.id]);
  }
  const top = (ids: string[]) => {
    const pts = ids.flatMap((id) => ix.byId.get(id)!.poly);
    return Math.min(...pts.map((p) => p[1] + p[0] * 1e-3));
  };
  return [...groups.values()].sort((a, b) => top(a) - top(b));
}

/**
 * Detail line `id` as a carve line (Detail step): allowed when neither end lands on another detail
 * line. Null when it can't be (not a detail line, or an end on one).
 */
export function toCarve(g: Graph, carve: Set<string>, id: string, tol: number): string[] | null {
  const l = g.lines.find((x) => x.id === id);
  if (!l || carve.has(id)) return null;
  const others = g.lines.filter((x) => x.id !== id && !carve.has(x.id)).map((x) => segOf(g, x));
  if (segOf(g, l).some((p) => onAny(p, others, tol))) return null;
  return [...carve, id];
}

/** A section per carve area, its patches painted on (no sewing numbers yet). */
export const regionSections = (regions: string[][]): Foundation => ({
  sections: regions.map((ids) => ({ id: newId(), patches: [], painted: ids.slice() })),
});

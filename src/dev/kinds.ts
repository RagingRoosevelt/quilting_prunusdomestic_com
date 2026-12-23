// Data quilts and EPP quilts for the Tests tab (dev server only): sweeps and extremes build them
// beside the layout quilts, as a quilter would make them in the app.
import { produce } from 'immer';
import { eppStarters } from '@/content/epp';
import { newDataPlan, presetSlot } from '@/model/data-quilt';
import { lookupEpp } from '@/model/epp/expand';
import { addPiece, newEppQuilt, refresh, setEdge } from '@/model/epp/quilt-ops';
import type { Pt } from '@/model/geometry/path';
import { generateFor } from '@/model/layout/slots';
import { syncDraft } from '@/model/library-items';
import type { RrqDoc } from '@/model/schema/project';
import type { Quilt } from '@/model/schema/quilt';
import type { Kit } from './fill-quilt';

export type DataKind = 'months' | 'weeks' | 'days';

/** The built-in data block each plan's spaces hold. */
const DATA_BLOCK: Record<DataKind, string> = {
  months: 'rrquilts.month-strip',
  weeks: 'rrquilts.week-strip',
  days: 'rrquilts.day-square',
};

/** The quilt as a data quilt (spec 025): its block spaces numbered in reading order with the
 *  plan's built-in block, shown with the built-in sample year (weeks: highs and lows). */
export function withData(doc: RrqDoc, quiltId: string, plan: DataKind, kit: Kit): RrqDoc {
  return produce(doc, (d) => {
    const q = d.project.quilts.find((x) => x.id === quiltId)!;
    const spaces = generateFor(q as Quilt)
      .slots.filter((s) => s.kind === 'block')
      .map((s) => s.id);
    const two = plan === 'weeks';
    q.data = {
      ...newDataPlan(d.units, 2027),
      plan,
      slots: two
        ? [presetSlot('temperature', d.units), presetSlot('temperature', d.units, 'Low')]
        : [presetSlot('temperature', d.units)],
      sim: { source: 'builtin', set: 'sample', series: two ? ['high', 'low'] : ['high'] },
      places: spaces.map((space, i) => ({ space, n: i + 1, block: DATA_BLOCK[plan] })),
    };
    syncDraft(d, kit.lookup);
  });
}

export interface EppGrid {
  /** Hexagon Flowers across and down, tiled edge to edge (rows kept level). */
  cols: number;
  rows: number;
  /** Length of 1 unit. */
  unit?: number;
  edge?: 'none' | 'close' | 'cut';
}

/** The built-in Hexagon Flower tiles the plane on the lattice 3a − b, a + 2b (a, b: neighboring
 *  hexagons' middles, 60° apart). */
function flowerLattice(): [Pt, Pt] {
  const hex = eppStarters().shapes.find((x) => x.notecard.name === 'Hexagon')!.outline;
  const mid = (i: number): Pt => {
    const [p, q] = [hex[i]!, hex[(i + 1) % hex.length]!];
    return [p[0] + q[0], p[1] + q[1]];
  };
  const [a, b] = [mid(0), mid(1)];
  return [
    [3 * a[0] - b[0], 3 * a[1] - b[1]],
    [a[0] + 2 * b[0], a[1] + 2 * b[1]],
  ];
}

/** An EPP quilt (spec 027): built-in Hexagon Flowers tiled edge to edge, every third in its
 *  second coloring, with the edge asked for. */
export function eppQuilt(doc: RrqDoc, name: string, g: EppGrid, kit: Kit) {
  const r = eppStarters().rosettes.find((x) => x.notecard.name === 'Hexagon Flower')!;
  const [u, v] = flowerLattice();
  const uu = u[0] * u[0] + u[1] * u[1];
  let q = newEppQuilt(name, doc.units, g.unit);
  let k = 0;
  for (let row = 0; row < g.rows; row++) {
    // Each row slid back by whole steps across, so the rows stay level and the quilt square-ish.
    const back = Math.round((row * (v[0] * u[0] + v[1] * u[1])) / uu);
    for (let col = 0; col < g.cols; col++) {
      const [i, j] = [col - back, row];
      q = addPiece(q, {
        rosette: r.id,
        at: [i * u[0] + j * v[0], i * u[1] + j * v[1]],
        turn: 0,
        scale: 1,
        ...(k++ % 3 === 2 ? { coloring: r.colorings[1]!.id } : {}),
      }).quilt;
    }
  }
  const lookup = lookupEpp(doc.project, [], kit.lookup);
  const cream = kit.colors[1] ?? kit.colors[0]!;
  q =
    g.edge === 'close'
      ? setEdge(q, { kind: 'close', fill: { color: cream } }, lookup)
      : g.edge === 'cut'
        ? setEdge(q, { kind: 'cut', rect: [0, 0, 0, 0] }, lookup)
        : refresh(q, lookup);
  const out = produce(doc, (d) => {
    d.project.quilts.push(q);
    syncDraft(d, kit.lookup);
  });
  return { doc: out, quiltId: q.id };
}

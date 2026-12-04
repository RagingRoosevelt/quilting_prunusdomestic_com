import { describe, expect, it } from 'vitest';
import type { Pt } from '@/model/fpp/sew';
import { addSeam, fromDrawing, type Graph } from '@/model/fpp/graph';
import { snapAt } from '@/model/fpp/snap';
import { FPP_DEFAULTS } from '@/model/fpp/prefs';

const square: Pt[] = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];
const graph = (): Graph => {
  let n = 0;
  return fromDrawing({ nodes: [], segments: [] }, [10, 10], square, () => `i${++n}`);
};
// 80 px per inch, as the prototype at 100 % on a 10 in block.
const px = (n: number) => n / 80;
const only = (...on: string[]) => {
  const s = structuredClone(FPP_DEFAULTS.snap);
  for (const k of ['nodes', 'grid', 'lines', 'align', 'hv', 'angle', 'edge'] as const)
    s[k].on = on.includes(k);
  return s;
};

describe('FPP snapping (spec 056)', () => {
  it('snaps to a corner or a line end first', () => {
    const g = graph();
    expect(snapAt(g, [0.1, 0.05], only('nodes', 'lines'), px).kind).toBe('node');
    expect(snapAt(g, [0.1, 0.05], only('nodes', 'lines'), px).p).toEqual([0, 0]);
  });
  it('snaps onto a line, and to an angle, and to where they meet', () => {
    const g = graph();
    addSeam(g, [0, 5], [10, 5]);
    const s = snapAt(g, [4, 5.08], only('lines'), px);
    expect(s.kind).toBe('line');
    expect(s.p[1]).toBeCloseTo(5);
    const a = snapAt(g, [3, 2.03], only('angle'), px, { froms: [[1, 2]] });
    expect(a.kind).toBe('0°');
    expect(a.p[1]).toBeCloseTo(2);
    const both = snapAt(g, [5.03, 4.95], only('lines', 'angle'), px, { froms: [[5, 1]] });
    expect(both.kind).toBe('90° + line');
    expect(both.p).toEqual([5, 5]);
  });
  it('lines up level only with the nearest node to the side', () => {
    const g = graph();
    addSeam(g, [1, 1.99], [1, 0]);
    addSeam(g, [6, 2.07], [6, 0]);
    expect(snapAt(g, [4.3, 2.03], only('hv'), px).p[1]).toBeCloseTo(2.07);
    expect(snapAt(g, [2.6, 2.03], only('hv'), px).p[1]).toBeCloseTo(1.99);
  });
  it('snaps to a grid point, and to a picture edge last', () => {
    const g = graph();
    const s = only('grid');
    s.grid.on = true;
    expect(snapAt(g, [2.54, 3.03], s, px).p).toEqual([2.5, 3]);
    const e = snapAt(g, [4, 4], only('edge'), px, { edge: () => [4.05, 4] });
    expect(e).toEqual({ p: [4.05, 4], kind: 'picture edge', guides: [] });
  });
});

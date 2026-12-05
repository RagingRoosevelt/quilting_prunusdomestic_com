import { describe, expect, it } from 'vitest';
import type { Pt } from '@/model/fpp/sew';
import {
  addSeam,
  deleteLine,
  deleteNode,
  dragTo,
  dropNode,
  fromDrawing,
  hostsOf,
  lineNear,
  looseEnds,
  nodeNear,
  runOn,
  splitAt,
  splitLine,
  startDrag,
  straightenAt,
  toDrawing,
  type Graph,
} from '@/model/fpp/graph';

const square: Pt[] = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];
function graph(): Graph {
  let n = 0;
  return fromDrawing({ nodes: [], segments: [] }, [10, 10], square, () => `i${++n}`);
}
const draw = (g: Graph, a: Pt, b: Pt) => {
  const [p, q] = runOn(g, a, b);
  return addSeam(g, p, q);
};
const lines = (g: Graph) =>
  g.lines.map((l) =>
    [g.nodes.get(l.a)!, g.nodes.get(l.b)!].map((p) => p.map((v) => Math.round(v * 100) / 100)),
  );

describe('FPP drawing: nothing splits on its own (spec 056)', () => {
  it('runs free ends on to the outline and to lines', () => {
    const g = graph();
    draw(g, [3, 5], [6, 5]);
    expect(lines(g)).toEqual([
      [
        [0, 5],
        [10, 5],
      ],
    ]);
    draw(g, [5, 4], [5, 2]); // up from the gap: down to the line, up to the edge
    expect(lines(g)[1]).toEqual([
      [5, 5],
      [5, 0],
    ]);
  });
  it('lets a T end sit on a line unsplit, slide along it and ride with it', () => {
    const g = graph();
    draw(g, [0, 5], [10, 5]);
    draw(g, [5, 5], [5, 10]);
    expect(g.lines).toHaveLength(2);
    const t = nodeNear(g, [5, 5], 1e-6)!;
    expect(hostsOf(g, t)).toHaveLength(1);
    // Slide along the horizontal line.
    let d = startDrag(g, t);
    dragTo(g, d, [7, 5.4], [7, 5.4], 1);
    expect(g.nodes.get(t)).toEqual([7, 5]);
    // Move the horizontal line's left end down its side: the T rides along.
    const left = nodeNear(g, [0, 5], 1e-6)!;
    d = startDrag(g, left);
    dragTo(g, d, [0, 4], [0, 4], 1);
    expect(g.nodes.get(left)).toEqual([0, 4]);
    expect(hostsOf(g, t)).toHaveLength(1);
    expect(looseEnds(g)).toEqual([]);
  });
  it('splits at a node or a point, and deleting the split node joins the halves', () => {
    const g = graph();
    draw(g, [0, 5], [10, 5]);
    draw(g, [5, 5], [5, 10]);
    const t = nodeNear(g, [5, 5], 1e-6)!;
    expect(splitAt(g, t)).toBe(1);
    expect(g.lines).toHaveLength(3);
    expect(splitLine(g, lineNear(g, [5, 8], 0.1)!, [5, 8])).not.toBeNull();
    expect(g.lines).toHaveLength(4);
    deleteNode(g, nodeNear(g, [5, 8], 1e-6)!);
    expect(lines(g)).toContainEqual([
      [5, 5],
      [5, 10],
    ]);
    deleteLine(g, lineNear(g, [5, 7], 0.1)!);
    expect(g.lines).toHaveLength(2);
  });
  it('drops a node on another to join them', () => {
    const g = graph();
    draw(g, [0, 3], [10, 3]);
    draw(g, [2, 3], [2, 10]);
    draw(g, [6, 3], [6, 10]);
    const a = nodeNear(g, [6, 3], 1e-6)!;
    const d = startDrag(g, a);
    dragTo(g, d, [2, 3], [2, 3], 1);
    dropNode(g, a);
    expect(nodeNear(g, [2, 3], 1e-6)).not.toBeNull();
    expect(g.nodes.has(a)).toBe(false);
  });
  it('doesn’t draw a stretch twice along a line already there', () => {
    const g = graph();
    draw(g, [0, 5], [10, 5]);
    expect(addSeam(g, [2, 5], [8, 5])).toBe(false);
    expect(addSeam(g, [0, 0], [10, 0])).toBe(false); // the outline
  });
  it('round-trips a drawing (0…1) through block units', () => {
    const g = graph();
    draw(g, [0, 2.5], [10, 2.5]);
    const d = toDrawing(g, [10, 10]);
    expect(d.nodes.map((n) => [n.x, n.y])).toEqual([
      [0, 0.25],
      [1, 0.25],
    ]);
    expect(d.segments[0]!.kind).toBe('line');
  });
  it('straightens a line drawn slightly bent, sliding along the line that crosses it', () => {
    const g = graph();
    // A line from (2,0) to (8,10) bent a little at (5.1, 5); a level line meets it there.
    const n = (id: string, p: Pt) => (g.nodes.set(id, p), id);
    const a = n('a', [2, 0]),
      m = n('m', [5.1, 5]),
      b = n('b', [8, 10]),
      c = n('c', [0, 5]);
    g.lines.push({ id: 'l1', a, b: m }, { id: 'l2', a: m, b }, { id: 'l3', a: c, b: m });
    expect(straightenAt(g, m)).toBe(true);
    const [x, y] = g.nodes.get(m)!;
    expect(y).toBeCloseTo(5); // still on the level line
    expect(x).toBeCloseTo(5); // now on the straight line from (2,0) to (8,10)
    expect(g.nodes.get(c)).toEqual([0, 5]);
    // Nothing nearly straight at a corner.
    expect(straightenAt(g, c)).toBe(false);
  });
});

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
  joinLines,
  lineNear,
  looseEnds,
  nodeNear,
  runOn,
  slightBends,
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
  it('joins two lines into one straight line, keeping what was attached', () => {
    const g = graph();
    const n = (id: string, p: Pt) => (g.nodes.set(id, p), id);
    // (2,0) → (5.1,5) → (8,10), bent at m; a level line from (0,5) meets m; r rides on the first.
    const a = n('a', [2, 0]),
      m = n('m', [5.1, 5]),
      b = n('b', [8, 10]),
      c = n('c', [0, 5]);
    const r = n('r', [3.55, 2.5]); // halfway along a–m
    const rx = n('rx', [0, 2.5]);
    g.lines.push(
      { id: 'l1', a, b: m },
      { id: 'l2', a: m, b },
      { id: 'l3', a: c, b: m },
      { id: 'l4', a: rx, b: r },
    );
    expect(joinLines(g, g.lines[0]!, g.lines[1]!)).toBe(true);
    // One line a–b now, m and r sitting along it, still on their own lines.
    expect(
      g.lines.filter((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a)),
    ).toHaveLength(1);
    expect(g.lines.some((l) => l.id === 'l1' || l.id === 'l2')).toBe(false);
    expect(hostsOf(g, m)).toHaveLength(1);
    expect(hostsOf(g, r)).toHaveLength(1);
    expect(g.nodes.get(m)![1]).toBeCloseTo(5); // slid along the level line
    expect(g.nodes.get(r)![1]).toBeCloseTo(2.5); // slid along its own level line
    // Lines that don't link: nothing.
    expect(
      joinLines(
        g,
        g.lines.find((l) => l.id === 'l3')!,
        g.lines.find((l) => l.id === 'l4')!,
      ),
    ).toBe(false);
  });
  it('finds lines that meet at a slight bend, not straight ones or corners', () => {
    const g = graph();
    const n = (id: string, p: Pt) => (g.nodes.set(id, p), id);
    const a = n('a', [0, 1]),
      m = n('m', [5, 1.1]), // a slight bend (about 2°)
      b = n('b', [10, 1]);
    const c = n('c', [0, 5]),
      k = n('k', [5, 5.00001]), // a hair off: counts as straight
      d = n('d', [10, 5]);
    const e = n('e', [5, 9]); // a corner at k
    g.lines.push(
      { id: 'l1', a, b: m },
      { id: 'l2', a: m, b },
      { id: 'l3', a: c, b: k },
      { id: 'l4', a: k, b: d },
      { id: 'l5', a: k, b: e },
    );
    const found = slightBends(g, 1e-3);
    expect(found.map((x) => x.n)).toEqual(['m']);
    expect(found[0]!.bend).toBeGreaterThan(1);
    expect(found[0]!.bend).toBeLessThan(5);
  });
  it('straightens only along the line, never round a detour', () => {
    const g = graph();
    const n = (id: string, p: Pt) => (g.nodes.set(id, p), id);
    // A line in three pieces, slightly bent, from (1,2) to (9,2.1); and a detour of as many
    // lines from its first piece's end up and over to its last piece's start.
    const a = n('a', [1, 2]),
      m1 = n('m1', [3.5, 2.05]),
      m2 = n('m2', [6.5, 2.02]),
      b = n('b', [9, 2.1]);
    const u = n('u', [5, 6]);
    g.lines.push(
      { id: 'p1', a, b: m1 },
      { id: 'p2', a: m1, b: m2 },
      { id: 'p3', a: m2, b },
      { id: 'd1', a: m1, b: u },
      { id: 'd2', a: u, b: m2 },
    );
    const before = g.lines.find((l) => l.id === 'd1')!;
    expect(joinLines(g, g.lines[0]!, g.lines[2]!)).toBe(true);
    // One line a–b; the detour's lines are still there, their ends sitting along it.
    expect(g.lines.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))).toBe(true);
    expect(g.lines).toContain(before);
    expect(hostsOf(g, m1)).toHaveLength(1);
    expect(hostsOf(g, m2)).toHaveLength(1);
    // A line off to the side isn't along it.
    expect(
      joinLines(
        g,
        g.lines.find((l) => l.id === 'd1')!,
        g.lines.at(-1)!,
      ),
    ).toBe(false);
  });
});

describe('near misses', () => {
  it('finds a node a hair off a line and puts it on it (FPP block 24 (3))', async () => {
    const { nearMisses, startDrag, dragTo, hostsOf } = await import('@/model/fpp/graph');
    const g = {
      nodes: new Map<string, Pt>([
        ['a', [0, 2]],
        ['b', [4, 2]],
        ['n', [2, 2.0004]], // 0.0004 off line a–b
        ['m', [2, 3]],
      ]),
      lines: [
        { id: 'ab', a: 'a', b: 'b' },
        { id: 'nm', a: 'n', b: 'm' },
      ],
      outline: [
        [0, 0],
        [4, 0],
        [4, 4],
        [0, 4],
      ] as Pt[],
      newId: () => 'x',
    };
    const near = nearMisses(g, 0.01);
    expect(near.map((x) => x.id)).toEqual(['n']);
    for (const { id, to } of near) {
      const d = startDrag(g, id);
      d.host = null;
      dragTo(g, d, to, to, 0);
    }
    expect(g.nodes.get('n')![1]).toBeCloseTo(2, 9);
    expect(hostsOf(g, 'n').map((l) => l.id)).toEqual(['ab']);
    expect(nearMisses(g, 0.01)).toEqual([]);
  });
});

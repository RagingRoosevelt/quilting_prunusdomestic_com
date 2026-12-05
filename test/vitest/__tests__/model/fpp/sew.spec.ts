import { describe, expect, it } from 'vitest';
import {
  checkOrder,
  findOrder,
  findSplit,
  growAll,
  index,
  joins,
  joinConflicts,
  joinText,
  joinTree,
  propose,
  stuckGroup,
  yJunctions,
  report,
} from '@/model/fpp/sew';
import { analyze, ordersText } from '@/model/fpp/hyper';
import { kaleidoscope, logCabin, owner85, sawtooth, squareInSquare, tumbling } from './fixtures';

const ids = (b: { patches: { id: string }[] }) => b.patches.map((p) => p.id);

describe('FPP sewing rule (spec 056, prototype I)', () => {
  it('sews a Log Cabin in one section, from the middle out', () => {
    const b = logCabin();
    const order = findOrder(index(b), ids(b));
    expect(order).not.toBeNull();
    expect(checkOrder(index(b), order!).ok).toBe(true);
    expect(propose(b)[0]!.sections).toHaveLength(1);
  });
  it('splits a Kaleidoscope into two halves joined along a straight line', () => {
    const b = kaleidoscope();
    const p = propose(b)[0]!;
    expect(p.sections).toHaveLength(2);
    expect(joinText(report(b, p.sections).tree)).toBe('Join A + B.');
  });
  it('needs sections for a Sawtooth Star and none work for a Tumbling Block', () => {
    expect(propose(sawtooth())[0]!.sections.length).toBeGreaterThan(1);
    expect(propose(tumbling())).toHaveLength(0);
    // None found: the patches a set-in seam holds are named, to show.
    expect(propose(tumbling()).stuck.length).toBeGreaterThan(1);
    expect(propose(sawtooth()).stuck).toEqual([]);
    // A Tumbling Block's middle is a Y: three seams, none straight on.
    expect(yJunctions(tumbling())).toHaveLength(1);
    expect(yJunctions(sawtooth())).toHaveLength(0);
  });
  it('agrees with the hypergraph test on every sample section', () => {
    for (const b of [logCabin(), kaleidoscope(), sawtooth(), squareInSquare()])
      for (const s of propose(b)[0]!.sections) expect(analyze(b, s).ok).toBe(true);
    expect(analyze(tumbling(), ids(tumbling())).ok).toBe(false);
  });
  it('counts orders, and says when there are too many to count', () => {
    const a = analyze(squareInSquare(), ids(squareInSquare()));
    expect(a.ok).toBe(true);
    expect(a.count).toBeGreaterThan(1000);
    expect(ordersText(-1)).toBe('too many sewing orders to count');
  });
  it('settles a big design quickly instead of giving up', () => {
    const b = owner85();
    expect(b.patches).toHaveLength(85);
    const t = Date.now();
    const r = propose(b, Date.now() + 5000);
    expect(Date.now() - t).toBeLessThan(1000);
    expect(r.gaveUp).toBe(false);
    const t2 = Date.now();
    analyze(b, ids(b));
    expect(Date.now() - t2).toBeLessThan(1500);
    expect(growAll(b).flat().sort()).toEqual(ids(b).sort());
  });
  it('finds an order exactly when a search over every order does', () => {
    // Every order, depth first: slow, but certain.
    const every = (ix: ReturnType<typeof index>, set: string[]) => {
      const go = (order: string[], left: string[]): boolean =>
        !left.length ||
        left.some(
          (id) =>
            joins(ix, order, [id]).ok &&
            go(
              [...order, id],
              left.filter((x) => x !== id),
            ),
        );
      return set.some((f) =>
        go(
          [f],
          set.filter((x) => x !== f),
        ),
      );
    };
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const b of [sawtooth(), kaleidoscope(), tumbling(), squareInSquare(), owner85()]) {
      const ix = index(b);
      for (let k = 0; k < 40; k++) {
        const set = [b.patches[Math.floor(rnd() * b.patches.length)]!.id];
        const n = 2 + Math.floor(rnd() * 6);
        while (set.length < n) {
          const nb = set.flatMap((id) => ix.neighbors(id)).filter((x) => !set.includes(x));
          if (!nb.length) break;
          set.push(nb[Math.floor(rnd() * nb.length)]!);
        }
        const o = findOrder(ix, set);
        expect(!!o).toBe(every(ix, set));
        if (o) expect(checkOrder(ix, o).ok).toBe(true);
      }
    }
  });
  it('names sections that touch but can never be joined, and none when a plan joins', () => {
    for (const b of [kaleidoscope(), sawtooth(), logCabin()]) {
      const p = propose(b)[0]!;
      expect(joinConflicts(index(b), p.sections)).toEqual([]);
    }
    // A Sawtooth Star's middle and one star point as a section: it wraps the next corner's square.
    const b = sawtooth();
    const ix = index(b);
    const all = ids(b);
    const conflicts = all.flatMap((x) =>
      all
        .filter((y) => y > x && ix.between(x, y).length)
        .map((y) => joinConflicts(ix, [[x, y], all.filter((z) => z !== x && z !== y)])),
    );
    expect(conflicts.some((c) => c.length > 0)).toBe(true);
  });
  it('finds a split that lets sections join when one joined too much', () => {
    // A tall left column A; on the right, B on top and C, D below. Section [C, A] sews, but B then
    // meets it round a corner; split after C, all four join (C + D, then B, then A).
    const r = (id: string, x0: number, y0: number, x1: number, y1: number) => ({
      id,
      poly: [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ] as [number, number][],
      m: [(x0 + x1) / 2, (y0 + y1) / 2] as [number, number],
    });
    const b = {
      size: [3, 2] as [number, number],
      patches: [r('A', 0, 0, 1, 2), r('B', 1, 0, 3, 1), r('C', 1, 1, 2, 2), r('D', 2, 1, 3, 2)],
    };
    const ix = index(b);
    const secs = [['C', 'A'], ['B'], ['D']];
    expect(checkOrder(ix, secs[0]!).ok).toBe(true);
    expect(joinTree(ix, secs)).toBeNull();
    expect(findSplit(ix, secs)).toMatchObject({ s: 0, k: 1, all: true, runs: [['A']] });
    expect(joinTree(ix, [['C'], ['A'], ['B'], ['D']])).not.toBeNull();
  });
  it('names the sections that join in pairs but not all together', () => {
    // A Tumbling Block's three faces: any two join, but not all three (the middle is a Y).
    const b = tumbling();
    const secs = ids(b).map((id) => [id]);
    expect(joinConflicts(index(b), secs)).toEqual([]);
    expect(joinTree(index(b), secs)).toBeNull();
    expect(stuckGroup(index(b), secs)).toEqual([0, 1, 2]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  centredOffset,
  defaultOffset,
  fewestSheets,
  groupGrid,
  joined,
  joinMarks,
  posterGrid,
} from '@/model/print/poster';
import type { Pt } from '@/model/geometry/path';

const rect = (w: number, h: number): Pt[] => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];

describe('poster printing (spec 059)', () => {
  it('lays sheets over a template, overlapping or butted, named by row and column', () => {
    const g = posterGrid(rect(12, 8), 12, 8, [7.5, 10], 'overlap', 0.5);
    expect(g.step).toEqual([7, 9.5]);
    expect(g.sheets.map((s) => s.name)).toEqual(['A1', 'A2']);
    expect(g.sheets[1]!.x).toBe(7);
    const t = posterGrid(rect(12, 8), 12, 8, [7.5, 10], 'trim', 0.5);
    expect(t.overlap).toBe(0);
    expect(t.sheets[1]!.x).toBe(7.5);
  });
  it('drops sheets with none of the template on them', () => {
    // A triangle filling only the top-left half of a 2 × 2 grid.
    const tri: Pt[] = [
      [0, 0],
      [14, 0],
      [0, 19],
    ];
    const g = posterGrid(tri, 14, 19, [7.5, 10], 'trim', 0);
    expect(g.rows * g.cols).toBe(4);
    expect(g.sheets.map((s) => s.name)).toEqual(['A1', 'A2', 'B1']);
  });
  it('finds the place that takes fewest sheets', () => {
    // 7.4 wide from a 1 in offset spills onto a second column; from the corner it fits one.
    const poly = rect(7.4, 9);
    expect(posterGrid(poly, 7.4, 9, [7.5, 10], 'trim', 0, [1, 0]).sheets).toHaveLength(2);
    const off = fewestSheets(poly, 7.4, 9, [7.5, 10], 'trim', 0);
    expect(posterGrid(poly, 7.4, 9, [7.5, 10], 'trim', 0, off).sheets).toHaveLength(1);
  });
  it('centers a template on the fewest rows and columns it needs from the corner', () => {
    // 12 × 8 on 7.5 × 10 overlapping ½: two columns (14.5 wide), one row (10 high).
    const off = centredOffset(rect(12, 8), 12, 8, [7.5, 10], 'overlap', 0.5);
    expect(off[0]).toBeCloseTo(1.25);
    expect(off[1]).toBeCloseTo(1);
    expect(posterGrid(rect(12, 8), 12, 8, [7.5, 10], 'overlap', 0.5, off).sheets).toHaveLength(2);
  });
  it('starts centred, or on the fewest sheets when that takes fewer', () => {
    const n = (poly: Pt[], w: number, h: number, off: [number, number]) =>
      posterGrid(poly, w, h, [7.5, 10], 'trim', 0, off).sheets.length;
    // A rectangle: centred takes no more sheets, so it stays centred.
    const r = rect(12, 8);
    expect(defaultOffset(r, 12, 8, [7.5, 10], 'trim', 0)).toEqual(
      centredOffset(r, 12, 8, [7.5, 10], 'trim', 0),
    );
    // A thin diagonal strip leaves sheets empty; the default takes the fewer of the two.
    const strip: Pt[] = [
      [0, 0],
      [1, 0],
      [20, 25],
      [19, 25],
    ];
    const mid = n(strip, 20, 25, centredOffset(strip, 20, 25, [7.5, 10], 'trim', 0));
    const few = n(strip, 20, 25, fewestSheets(strip, 20, 25, [7.5, 10], 'trim', 0));
    expect(n(strip, 20, 25, defaultOffset(strip, 20, 25, [7.5, 10], 'trim', 0))).toBe(
      Math.min(mid, few),
    );
  });
  it('puts registration marks on the joins, off the template’s lines', () => {
    const poly = rect(12, 8);
    const g = posterGrid(poly, 12, 8, [7.5, 10], 'overlap', 0.5);
    const edges = poly.map((a, i): [Pt, Pt] => [a, poly[(i + 1) % 4]!]);
    // A line right where a mark would go moves it.
    const marks = joinMarks(
      g,
      [7.5, 10],
      [
        ...edges,
        [
          [7, 2.5],
          [7.5, 2.5],
        ],
      ],
      0.2,
    );
    expect(marks.length).toBe(2);
    for (const [x, y] of marks) {
      expect(x).toBeCloseTo(7.25); // the middle of the overlap
      expect(Math.abs(y - 2.5)).toBeGreaterThan(0.2);
    }
  });
});

describe('multi-page groups', () => {
  it('puts smaller templates on the sheets a bigger one uses, never adding sheets to it', async () => {
    const { groupLayout, groupGrid } = await import('@/model/print/poster');
    const page: [number, number] = [7.5, 10];
    const tri: Pt[] = [
      [0, 0],
      [14, 0],
      [0, 19],
    ];
    const big = { key: 'A', poly: tri, w: 14, h: 19 };
    const small = { key: 'B', poly: rect(4, 3), w: 4, h: 3 };
    const alone = groupGrid(
      [big],
      groupLayout([big], page, 'trim', 0, 0.25, () => undefined),
      page,
      'trim',
      0,
    );
    const at = groupLayout([small, big], page, 'trim', 0, 0.25, () => undefined);
    const g = groupGrid([small, big], at, page, 'trim', 0);
    expect(g.sheets).toHaveLength(alone.sheets.length);
  });
  it('gives a template sheets of its own when it doesn’t fit', async () => {
    const { groupLayout, groupGrid } = await import('@/model/print/poster');
    const page: [number, number] = [7.5, 10];
    const a = { key: 'A', poly: rect(14, 19), w: 14, h: 19 };
    const b = { key: 'B', poly: rect(9, 4), w: 9, h: 4 };
    const at = groupLayout([a, b], page, 'trim', 0, 0.25, () => undefined);
    const g = groupGrid([a, b], at, page, 'trim', 0);
    expect(g.sheets).toHaveLength(4 + 2);
    // Under A's two rows of sheets, no gap, within A's two columns.
    expect(at.get('B')![1]).toBeGreaterThan(19);
    expect(at.get('B')![1]).toBeLessThan(20 + 10);
    expect(at.get('B')![0] + 9).toBeLessThanOrEqual(15);
  });
  it('keeps saved places, overlapping or not, and says when they overlap', async () => {
    const { groupLayout, overlaps } = await import('@/model/print/poster');
    const page: [number, number] = [7.5, 10];
    const a = { key: 'A', poly: rect(9, 4), w: 9, h: 4 };
    const b = { key: 'B', poly: rect(9, 4), w: 9, h: 4 };
    const at = groupLayout([a, b], page, 'trim', 0, 0.25, () => [1, 1]);
    expect(at.get('A')).toEqual([1, 1]);
    expect(at.get('B')).toEqual([1, 1]);
    expect(overlaps([a, b], at)).toBe(true);
    expect(
      overlaps(
        [a, b],
        groupLayout([a, b], page, 'trim', 0, 0.25, () => undefined),
      ),
    ).toBe(false);
  });
});

describe('joins only where a template reaches across', () => {
  it('leaves two templates side by side on their own sheets unjoined', () => {
    const page: [number, number] = [8, 10];
    const sq = (w: number, h: number) =>
      [
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ] as [number, number][];
    // A spans sheets (0,0)-(0,1); B sits alone on (0,2).
    const pieces = [
      { key: 'a', poly: sq(12, 4), w: 12, h: 4 },
      { key: 'b', poly: sq(4, 4), w: 4, h: 4 },
    ];
    const at = new Map<string, [number, number]>([
      ['a', [1, 1]],
      ['b', [17, 1]],
    ]);
    const g = groupGrid(pieces, at, page, 'trim', 0);
    expect(g.sheets.map((s) => s.col)).toEqual([0, 1, 2]);
    expect(joined(g, 0, 0, 0, 1)).toBe(true);
    expect(joined(g, 0, 1, 0, 2)).toBe(false);
    expect(joined(g, 0, 2, 0, 1)).toBe(false);
    // Marks only on the joined edge.
    expect(joinMarks(g, page, [], 0.2).every((p) => p[0] === 8)).toBe(true);
  });
});

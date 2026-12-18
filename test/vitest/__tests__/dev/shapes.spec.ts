import { describe, expect, it } from 'vitest';
import {
  insideShare,
  measure,
  normalize,
  outline,
  regularCorners,
  setCornerAngle,
  setSideLength,
  sidesTable,
  sweepThrough,
  toQuilt,
  toUnit,
  type QuiltShape,
} from '@/dev/shapes/shape';
import type { Pt } from '@/model/geometry/path';

const base: QuiltShape = { kind: 'circle', sides: 6, size: 40, turn: 0, center: [50, 50] };

describe('quilt shapes', () => {
  it('a 40 in circle measures 40 across, π × 40 round', () => {
    const m = measure(outline(base));
    expect(m.width).toBeCloseTo(40, 1);
    expect(m.around).toBeCloseTo(Math.PI * 40, 0);
  });
  it('a 60° diamond is as wide as tan 30° of its length', () => {
    const m = measure(outline({ ...base, kind: 'diamond60' }));
    expect(m.height).toBeCloseTo(40);
    expect(m.width).toBeCloseTo(40 * Math.tan(Math.PI / 6));
  });
  it('turns and moves round trip', () => {
    const s = { ...base, turn: 33 };
    const p: Pt = [0.2, -0.4];
    const q = toUnit(s, toQuilt(s, p));
    expect(q[0]).toBeCloseTo(0.2);
    expect(q[1]).toBeCloseTo(-0.4);
  });
  it('a regular hexagon table: equal sides, 120° corners; edits keep the others', () => {
    const c = regularCorners(6);
    const t = sidesTable(c, 40);
    for (const r of t) {
      expect(r.length).toBeCloseTo(20);
      expect(r.angle).toBeCloseTo(120);
    }
    const longer = setSideLength(c, 0, 30, 40);
    expect(sidesTable(longer, 40)[0]!.length).toBeCloseTo(30);
    const wider = setCornerAngle(c, 2, 100);
    expect(sidesTable(wider, 1)[2]!.angle).toBeCloseTo(100);
  });
  it('a square fully inside counts 1, half outside about 0.5', () => {
    const shape: Pt[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    const sq = (x: number): Pt[] => [
      [x, 2],
      [x + 4, 2],
      [x + 4, 6],
      [x, 6],
    ];
    expect(insideShare(sq(2), shape)).toBe(1);
    expect(insideShare(sq(8), shape)).toBeCloseTo(0.5);
  });
  it('an arc through the pointer bulges toward it', () => {
    const a: Pt = [0, 0];
    const b: Pt = [10, 0];
    expect(Math.abs(sweepThrough(a, b, [5, 5]))).toBeCloseTo(180, 0);
    expect(Math.sign(sweepThrough(a, b, [5, 2]))).toBe(-Math.sign(sweepThrough(a, b, [5, -2])));
  });
  it('custom paths are centered with their larger side 1', () => {
    const n = normalize([['M', 10, 10], ['L', 30, 10], ['L', 30, 20], ['Z']]);
    expect(n.drawn).toBe(20);
    expect(n.path[0]).toEqual(['M', -0.5, -0.25]);
  });
});

describe('shape borders (prototype)', () => {
  it('moves a square in by the border width, either winding, and refuses one too wide', async () => {
    const { inset, borderRings } = await import('@/dev/shapes/shape');
    const sq: [number, number][] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    expect(inset(sq, 2)).toEqual([
      [2, 2],
      [8, 2],
      [8, 8],
      [2, 8],
    ]);
    const back = inset(sq.slice().reverse(), 2)!;
    expect(back.map(([x, y]) => [Math.round(x), Math.round(y)])).toEqual([
      [2, 8],
      [8, 8],
      [8, 2],
      [2, 2],
    ]);
    expect(inset(sq, 6)).toBeNull();
    const rings = borderRings(sq, [
      { width: 1, color: '#000' },
      { width: 2, color: '#fff' },
    ])!;
    expect(rings[1]!.inner[0]).toEqual([3, 3]);
  });
});

describe('layout under the shape (prototype)', () => {
  it('grows to cover the shape whatever the block size', async () => {
    const { readFileSync } = await import('node:fs');
    const { parseProject } = await import('@/model/io');
    const { placed, shapedBase, middleOf } = await import('@/dev/shapes/placed');
    const { generateFor } = await import('@/model/layout/slots');
    const { measure, outline } = await import('@/dev/shapes/shape');
    const r = await parseProject(readFileSync('public/demo/block-quilts.rrq', 'utf8'));
    if (!r.ok) throw new Error('demo');
    for (const q of r.doc.project.quilts.filter((x) => /point/i.test(x.layout.style)))
      for (const block of [2, 5, 14]) {
        const base = shapedBase(q, block);
        const shape = {
          kind: 'regular' as const,
          sides: 6,
          size: 77,
          turn: 0,
          center: middleOf(base),
        };
        const at = placed(base, shape, [], new Map());
        const [x0, y0, x1, y1] = generateFor(at.quilt).center;
        const b = measure(outline(at.shape)).box;
        expect([
          b[0] >= x0 - 1e-6,
          b[1] >= y0 - 1e-6,
          b[2] <= x1 + 1e-6,
          b[3] <= y1 + 1e-6,
        ]).toEqual([true, true, true, true]);
      }
  });
});

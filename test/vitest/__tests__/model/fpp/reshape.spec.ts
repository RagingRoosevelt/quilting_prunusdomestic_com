import { describe, expect, it } from 'vitest';
import {
  centred,
  clipToConvex,
  cutToOutline,
  placePath,
  placePoint,
  withOutline,
} from '@/model/fpp/reshape';
import { SHAPE_OUTLINE } from '@/model/blocks/shape';

describe('FPP block copied in another shape (spec 056)', () => {
  it('clips a seam to a convex outline, and drops one wholly outside', () => {
    const sq: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    expect(clipToConvex([-1, 0.5], [2, 0.5], sq)).toEqual([
      [0, 0.5],
      [1, 0.5],
    ]);
    expect(clipToConvex([2, 2], [3, 3], sq)).toBeNull();
  });
  it('cuts a square block’s seams to a triangle', () => {
    let n = 0;
    const d = cutToOutline(
      {
        nodes: [
          { id: 'a', x: 0, y: 0.9 },
          { id: 'b', x: 1, y: 0.9 },
          { id: 'c', x: 0, y: 0.05 },
          { id: 'd', x: 0.2, y: 0.05 },
        ],
        segments: [
          { id: 's1', kind: 'line', from: 'a', to: 'b' },
          { id: 's2', kind: 'line', from: 'c', to: 'd' },
        ],
      },
      SHAPE_OUTLINE.triangle,
      () => `n${++n}`,
    );
    // The low seam crosses the triangle; the one in the top corner is outside it.
    expect(d.segments.map((s) => s.id)).toEqual(['s1']);
    const xs = d.nodes.map((p) => p.x).sort((a, b) => a - b);
    expect(xs[0]).toBeGreaterThan(0);
    expect(xs[1]).toBeLessThan(1);
  });

  it('places the block on the new one, moved and scaled, without stretching', () => {
    const from: [number, number] = [10, 10],
      to: [number, number] = [10, 8];
    // Centred at its own size: the middle stays the middle, a 10-unit side stays 10 units.
    const c = centred(from, to);
    expect(placePoint([0.5, 0.5], from, to, c)).toEqual([0.5, 0.5]);
    const [a, b] = [placePoint([0, 0], from, to, c), placePoint([1, 1], from, to, c)];
    expect((b[0] - a[0]) * to[0]).toBeCloseTo(10);
    expect((b[1] - a[1]) * to[1]).toBeCloseTo(10);
    // Half size, moved to the corner.
    const half = { s: 0.5, t: [0, 0] as [number, number] };
    expect(placePoint([1, 1], from, to, half)).toEqual([0.5, 5 / 8]);
    // Paths: points placed, an arc keeps its sweep.
    const f = (p: [number, number]) => placePoint(p, from, to, half);
    expect(placePath([['M', 0, 0], ['L', 1, 0], ['A', 1, 1, 90], ['Z']] as const, f)).toEqual([
      ['M', 0, 0],
      ['L', 0.5, 0],
      ['A', 0.5, 5 / 8, 90],
      ['Z'],
    ]);
  });

  it('keeps the old edge as seams inside the new shape, and none along its edge', () => {
    let n = 0;
    const id = () => `n${n++}`;
    const sq: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    // The old block shrunk into the new one's top-left quarter: two of its sides are inside.
    const half = withOutline({ nodes: [], segments: [] }, sq, id);
    const moved = {
      ...half,
      nodes: half.nodes.map((p) => ({ ...p, x: p.x / 2, y: p.y / 2 })),
    };
    expect(cutToOutline(moved, sq, id).segments).toHaveLength(2);
    // At full size it lies along the new edge: no seams.
    expect(cutToOutline(half, sq, id).segments).toHaveLength(0);
  });
});

describe('placing turned', () => {
  it('turns points and the picture about the placed block’s middle', async () => {
    const { placePoint, placeFrame } = await import('@/model/fpp/reshape');
    const place = { s: 1, t: [0, 0] as [number, number], r: 90 };
    // A quarter turn clockwise on screen: the top-left corner goes to the top-right.
    const [x, y] = placePoint([0, 0], [10, 10], [10, 10], place);
    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(0);
    const f = placeFrame({ x: 0, y: 0, w: 0.5, h: 0.5 }, 100, [10, 10], [10, 10], place);
    expect(f.rotate).toBe(-170);
    expect(f.frame.x + f.frame.w / 2).toBeCloseTo(0.75);
    expect(f.frame.y + f.frame.h / 2).toBeCloseTo(0.25);
  });
});

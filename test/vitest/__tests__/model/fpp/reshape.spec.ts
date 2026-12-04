import { describe, expect, it } from 'vitest';
import { clipToConvex, cutToOutline } from '@/model/fpp/reshape';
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
});

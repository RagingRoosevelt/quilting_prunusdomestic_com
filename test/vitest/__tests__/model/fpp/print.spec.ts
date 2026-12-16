import { describe, expect, it } from 'vitest';
import { merge } from '@/model/fpp/print';
import { area, labelBox } from '@/model/print/polygon';
import type { Pt } from '@/model/geometry/path';

const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

describe('FPP section templates (spec 056)', () => {
  it('outlines a section round its patches, the seams between them inside', () => {
    // A long patch below two short ones: its top edge meets both, split where they meet.
    const { outline, inner } = merge([rect(0, 0, 2, 1), rect(0, 1, 1, 2), rect(1, 1, 2, 2)], 1e-6);
    expect(area(outline)).toBeCloseTo(4);
    expect(outline).toHaveLength(4); // the square's corners only
    const length = inner.reduce((t, [a, b]) => t + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
    expect(length).toBeCloseTo(3); // under both (2) and between them (1)
  });
  it('fits a label inside a long thin patch, turned along it', () => {
    // A sliver 6 long and at most 0.6 wide, slanting.
    const sliver: Pt[] = [
      [0, 0],
      [6, 3],
      [5.6, 3.4],
    ];
    const k = 2; // twice as wide as tall
    const { p, size, deg } = labelBox(sliver, k);
    expect(size).toBeGreaterThan(0.1);
    expect(Math.abs(deg)).toBeGreaterThan(10); // turned along it
    // Its corners stay inside the sliver.
    const r = (deg * Math.PI) / 180;
    const corner = (dx: number, dy: number): Pt => {
      const [x, y] = [(dx * k * size) / 2, (dy * size) / 2];
      return [p[0] + x * Math.cos(r) - y * Math.sin(r), p[1] + x * Math.sin(r) + y * Math.cos(r)];
    };
    const inside = ([x, y]: Pt) => {
      let c = false;
      for (let i = 0, j = sliver.length - 1; i < sliver.length; j = i++) {
        const [xi, yi] = sliver[i]!,
          [xj, yj] = sliver[j]!;
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      expect(inside(corner(dx!, dy!))).toBe(true);
  });
  it('keeps a label centred on a point given inside the patch (its centroid)', () => {
    // A right triangle: its centroid (1, 1) is not where the biggest label would go.
    const tri: Pt[] = [
      [0, 0],
      [3, 0],
      [0, 3],
    ];
    const { p, size } = labelBox(tri, 1, [1, 1]);
    expect(p[0]).toBeCloseTo(1);
    expect(p[1]).toBeCloseTo(1);
    expect(size).toBeGreaterThan(0.5);
    // A point outside falls back to anywhere it fits.
    expect(labelBox(tri, 1, [5, 5]).size).toBeGreaterThan(0.5);
  });
});

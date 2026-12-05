import { describe, expect, it } from 'vitest';
import { merge } from '@/model/fpp/print';
import { area } from '@/model/print/polygon';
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
});

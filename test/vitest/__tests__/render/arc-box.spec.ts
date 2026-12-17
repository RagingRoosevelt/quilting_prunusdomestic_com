import { describe, expect, it } from 'vitest';
import { arcBox } from '@/render/draw-block';
import { arcMidpoint } from '@/editor/draw-ops';
import { pointAt } from '@/model/geometry/path';
import type { Pt } from '@/model/geometry/affine';

describe('arcBox', () => {
  for (const sweep of [60, 90, 179, 200, 300, -240]) {
    it(`holds every point of a ${sweep}° arc`, () => {
      const a: Pt = [0, 0],
        b: Pt = [4, 0];
      const box = arcBox(a, arcMidpoint(a, b, sweep), b);
      const xs = box.map((q) => q[0]),
        ys = box.map((q) => q[1]);
      for (let i = 0; i <= 20; i++) {
        const q = pointAt({ kind: 'arc', a, b, sweep }, i / 20);
        expect(q[0]).toBeGreaterThanOrEqual(Math.min(...xs) - 1e-6);
        expect(q[0]).toBeLessThanOrEqual(Math.max(...xs) + 1e-6);
        expect(q[1]).toBeGreaterThanOrEqual(Math.min(...ys) - 1e-6);
        expect(q[1]).toBeLessThanOrEqual(Math.max(...ys) + 1e-6);
      }
    });
  }
});

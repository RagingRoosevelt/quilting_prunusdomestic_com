import { describe, expect, it } from 'vitest';
import { arcBox, arcMidpoint, sweepFromApex } from '@/editor/draw-ops';
import type { Pt } from '@/model/geometry/affine';

const sub = (p: Pt, q: Pt): Pt => [p[0] - q[0], p[1] - q[1]];
const dot = (p: Pt, q: Pt) => p[0] * q[0] + p[1] * q[1];
const len = (p: Pt) => Math.hypot(p[0], p[1]);

describe('an arc’s control box', () => {
  const a: Pt = [1, 2],
    b: Pt = [5, 3];
  for (const sweep of [30, 90, 150, -120]) {
    it(`${sweep}°: legs touch the circle, the corner on the line from the centre through the middle`, () => {
      const { apex, center } = arcBox(a, b, sweep);
      const r = len(sub(a, center));
      expect(len(sub(b, center))).toBeCloseTo(r);
      // Tangent legs: each at a right angle to its radius.
      expect(dot(sub(apex, a), sub(a, center))).toBeCloseTo(0);
      expect(dot(sub(apex, b), sub(b, center))).toBeCloseTo(0);
      // Centre, the arc's middle and the corner in a line.
      const mid = arcMidpoint(a, b, sweep);
      const u = sub(mid, center),
        v = sub(apex, center);
      expect(u[0] * v[1] - u[1] * v[0]).toBeCloseTo(0);
      expect(dot(u, v)).toBeGreaterThan(0);
      // Dragging the corner gives the same arc back.
      expect(sweepFromApex(a, b, apex)).toBeCloseTo(sweep);
    });
  }
  it('a quarter circle’s box is a square', () => {
    const { apex, center } = arcBox(a, b, 90);
    expect(len(sub(apex, a))).toBeCloseTo(len(sub(center, a)));
  });
});

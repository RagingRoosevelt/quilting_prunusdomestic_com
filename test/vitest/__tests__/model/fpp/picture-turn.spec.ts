import { describe, expect, it } from 'vitest';
import { fromImg, toImg, type Mapping } from '@/model/fpp/picture';

describe('a turned picture', () => {
  const m: Mapping = { frame: { x: 2, y: 1, w: 4, h: 2, rot: 90 }, W: 400, H: 200 };
  it('maps block points to picture pixels and back', () => {
    for (const p of [
      [3, 2],
      [4, 2],
      [5.5, 1.2],
    ] as [number, number][]) {
      const q = fromImg(m, toImg(m, p));
      expect(q[0]).toBeCloseTo(p[0]);
      expect(q[1]).toBeCloseTo(p[1]);
    }
  });
  it("turns about the frame's middle: the top-left pixel lands at the top right, turned 90°", () => {
    const q = fromImg(m, [0, 0]);
    // Middle (4, 2); top-left (2, 1) is (-2, -1) from it, turned clockwise 90° → (1, -2).
    expect(q[0]).toBeCloseTo(5);
    expect(q[1]).toBeCloseTo(0);
  });
});

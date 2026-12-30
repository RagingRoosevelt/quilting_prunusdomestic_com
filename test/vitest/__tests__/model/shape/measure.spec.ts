// Measuring a quilt shape (spec 055): box, area, length round, curved or not.
import { describe, expect, it } from 'vitest';
import { measure } from '@/model/shape/measure';
import { pathOf, shapeOutline } from '@/model/shape/shape';

describe('measure', () => {
  it('a 10 × 4 rectangle', () => {
    const m = measure(
      pathOf([
        [1, 2],
        [11, 2],
        [11, 6],
        [1, 6],
      ]),
    );
    expect(m).toMatchObject({ box: [1, 2, 11, 6], width: 10, height: 4, curved: false });
    expect(m.area).toBeCloseTo(40);
    expect(m.around).toBeCloseTo(28);
  });
  it("a 100 in circle's length round to a thousandth", () => {
    const m = measure(shapeOutline({ kind: 'circle', size: 100, at: [0, 0] }));
    expect(m.curved).toBe(true);
    expect(Math.abs(m.around - Math.PI * 100)).toBeLessThan(1e-3);
    expect(m.area).toBeCloseTo(Math.PI * 2500, 0);
  });
});

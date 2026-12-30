// Cutting a space to a quilt shape's outline (spec 055): exact for convex straight spaces, arcs
// kept; whole when inside; nothing when they barely meet.
import { describe, expect, it } from 'vitest';
import { flattenLoop, pathToSegs, signedArea } from '@/model/geometry/path';
import { clipToOutline, cutter, toPath } from '@/model/layout/clip';
import type { PathCommand } from '@/model/schema/shared';
import { shapeOutline } from '@/model/shape/shape';

const area = (p: PathCommand[]) => Math.abs(signedArea(flattenLoop(pathToSegs(p, [1, 1]), 1e-5)));
const square = (x: number, y: number, s: number) =>
  toPath([
    [x, y],
    [x + s, y],
    [x + s, y + s],
    [x, y + s],
  ]);

describe('clipToOutline', () => {
  const circle = cutter(shapeOutline({ kind: 'circle', size: 20, at: [0, 0] }, [10, 10]));
  it('keeps a square inside whole and leaves out one outside', () => {
    expect(clipToOutline(square(8, 8, 4), circle)).toBe('whole');
    expect(clipToOutline(square(30, 30, 4), circle)).toBeNull();
    // Only a corner touching the circle's box, outside the circle.
    expect(clipToOutline(square(-4, -4, 4.5), circle)).toBeNull();
  });
  it('cuts a square across the circle with a true arc', () => {
    const cut = clipToOutline(square(14, 6, 8), circle);
    expect(Array.isArray(cut) && cut.some((c) => c[0] === 'A')).toBe(true);
    // The circle right of x = 14 between y = 6 and 14: ∫ (√(100 − t²) − 4) dt over −4…4.
    const F = (t: number) => (t / 2) * Math.sqrt(100 - t * t) + 50 * Math.asin(t / 10);
    // (The test measures the arc flattened, so to a ten-thousandth.)
    expect(area(cut as PathCommand[])).toBeCloseTo(F(4) - F(-4) - 32, 3);
  });
  it("cuts a square across a tree skirt's slit", () => {
    const skirt = cutter(
      shapeOutline({ kind: 'hexSkirt', size: 36, hole: 5, slit: 1, at: [0, 0] }, [0, 0]),
    );
    // A 6 in square over the slit, left of the hole: the slit's 1 in strip is taken out.
    const cut = clipToOutline(square(-14, -3, 6), skirt);
    expect(area(cut as PathCommand[])).toBeCloseTo(36 - 6, 3);
  });
  it('a concave irregular polygon cuts a square in its notch', () => {
    const notch = cutter(
      toPath([
        [0, 0],
        [10, 0],
        [10, 10],
        [5, 4],
        [0, 10],
      ]),
    );
    const cut = clipToOutline(square(3, 3, 4), notch);
    expect(Array.isArray(cut)).toBe(true);
    expect(area(cut as PathCommand[])).toBeLessThan(16);
    expect(area(cut as PathCommand[])).toBeGreaterThan(8);
  });
});

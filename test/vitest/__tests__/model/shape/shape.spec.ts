// Quilt shape geometry (spec 055), ported from the prototype's tests.
import { describe, expect, it } from 'vitest';
import { pointInPolygon, type Pt } from '@/model/geometry/path';
import type { QuiltShape } from '@/model/schema/quilt';
import { measure, polygonOf } from '@/model/shape/measure';
import {
  cornersProblem,
  newShape,
  otherWayUp,
  regularCorners,
  setCornerAngle,
  setSideLength,
  shapeName,
  shapeOutline,
  shapeProblem,
  sidesTable,
  skirtCutout,
  skirtOutside,
  skirtSize,
} from '@/model/shape/shape';

const base: QuiltShape = { kind: 'circle', size: 40, at: [0, 0] };
const m = (s: QuiltShape) => measure(shapeOutline(s));

describe('quilt shapes', () => {
  it('a 40 in circle measures 40 across, π × 40 round, with curves', () => {
    expect(m(base).width).toBeCloseTo(40, 3);
    expect(m(base).around).toBeCloseTo(Math.PI * 40, 2);
    expect(m(base).curved).toBe(true);
  });
  it('a 60° diamond is as wide as tan 30° of its length', () => {
    const d = m({ ...base, kind: 'diamond60' });
    expect(d.height).toBeCloseTo(40);
    expect(d.width).toBeCloseTo(40 * Math.tan(Math.PI / 6));
    expect(d.curved).toBe(false);
  });
  it('the other way up: diamonds lie across, a hexagon stands on a side, a circle has none', () => {
    expect(otherWayUp(base)).toBeNull();
    expect(otherWayUp({ ...base, kind: 'treeSkirt' })).toBeNull();
    const diamond: QuiltShape = { ...base, kind: 'diamond60' };
    expect(otherWayUp(diamond)).toEqual({
      names: ['Long way up and down', 'Long way across'],
      turned: false,
    });
    const d = m({ ...diamond, turned: true });
    expect(d.width).toBeCloseTo(40);
    expect(d.height).toBeCloseTo(40 * Math.tan(Math.PI / 6));
    // Point up: corners top and bottom; side up: a flat top as wide as a side (half across).
    const hex: QuiltShape = { ...base, kind: 'regular', sides: 6 };
    expect(m(hex).height).toBeCloseTo(40);
    const side = { ...hex, turned: true };
    expect(m(side).width).toBeCloseTo(40);
    const top = shapeOutline(side)
      .filter((c) => c[0] !== 'Z')
      .map((c) => c[2])
      .filter((y) => Math.abs(y + m(side).height / 2) < 1e-6);
    expect(top).toHaveLength(2);
    expect(otherWayUp(side)!.turned).toBe(true);
  });
  it('is named for what it is', () => {
    expect(shapeName({ kind: 'regular', sides: 8 })).toBe('Regular octagon');
    expect(shapeName({ kind: 'irregular', sides: 5 })).toBe('Irregular, 5 sides');
    expect(shapeName({ kind: 'hexSkirt' })).toBe('Hexagonal tree skirt');
  });
  it('a regular hexagon table: equal sides, 120° corners; edits keep the others', () => {
    const c = regularCorners(6);
    for (const r of sidesTable(c, 40)) {
      expect(r.length).toBeCloseTo(20);
      expect(r.angle).toBeCloseTo(120);
    }
    expect(sidesTable(setSideLength(c, 0, 30, 40), 40)[0]!.length).toBeCloseTo(30);
    expect(sidesTable(setCornerAngle(c, 2, 100), 1)[2]!.angle).toBeCloseTo(100);
  });
  it('turns away corners that cross or have no area', () => {
    expect(cornersProblem(regularCorners(5))).toBeNull();
    const bow: Pt[] = [
      [0, 0],
      [2, 2],
      [2, 0],
      [0, 1],
    ];
    expect(cornersProblem(bow)).toBe('crosses itself');
    expect(
      cornersProblem([
        [0, 0],
        [1, 0],
        [2, 0],
      ]),
    ).toBe('has no area');
    const irregular = newShape('irregular', { size: 40, sides: 5, units: 'in', at: [0, 0] });
    expect(shapeProblem(irregular)).toBeNull();
    expect(shapeProblem({ ...irregular, corners: bow })).toBe(
      'has a corner count unlike its sides',
    );
    expect(shapeProblem({ ...irregular, sides: 4, corners: bow })).toBe('crosses itself');
  });
});

describe('tree skirts', () => {
  // Owner, 2026-12-29: 3.5 in per foot of tree plus 17 in, to the nearest 6 in or 15 cm; a 5 in
  // hole in the middle and a 1 in slit out to the left.
  it('sizes a skirt by the tree, in inches or centimetres', () => {
    expect([3, 6, 7, 15].map((h) => skirtSize(h, 'in'))).toEqual([30, 36, 42, 72]);
    expect([1, 2, 5].map((h) => skirtSize(h, 'cm'))).toEqual([75, 105, 195]);
  });
  it('a 5 in hole and a 1 in slit, or 12.5 cm and 2 cm; the hexagonal one side up', () => {
    expect(skirtCutout('in')).toEqual({ hole: 5, slit: 1 });
    expect(skirtCutout('cm')).toEqual({ hole: 12.5, slit: 2 });
    const hex = newShape('hexSkirt', { size: 1, sides: 6, units: 'in', at: [0, 0], tree: 7 });
    expect(hex).toMatchObject({ size: 42, tree: 7, hole: 5, slit: 1, turned: true });
    expect(shapeProblem(hex)).toBeNull();
    expect(shapeProblem({ ...hex, hole: 40 })).toBe('has a hole too big for it');
  });
  it('cuts a keyhole: a hole in the middle and a slit out to the left, bound all round', () => {
    const cut: QuiltShape = { kind: 'treeSkirt', size: 36, hole: 5, slit: 1, at: [0, 0] };
    const poly = polygonOf(shapeOutline(cut));
    const inside = (p: Pt) => pointInPolygon(p, poly);
    expect(inside([0, 0])).toBe(false); // the hole
    expect(inside([-10, 0])).toBe(false); // the slit
    expect(inside([-10, 0.8])).toBe(true); // beside it
    expect(inside([10, 0])).toBe(true); // across from it
    expect(inside([0, 3])).toBe(true); // just past the hole
    const k = m(cut);
    // Across from the slit's edge on the left: just under 36.
    expect(k.width).toBeCloseTo(18 + Math.sqrt(18 * 18 - 0.25), 3);
    expect(k.height).toBeCloseTo(36, 2);
    const [R, r, w] = [18, 2.5, 0.5];
    const around =
      R * (2 * Math.PI - 2 * Math.asin(w / R)) +
      r * (2 * Math.PI - 2 * Math.asin(w / r)) +
      2 * (Math.sqrt(R * R - w * w) - Math.sqrt(r * r - w * w));
    expect(k.around).toBeCloseTo(around, 2);
    expect(k.area).toBeCloseTo(Math.PI * (R * R - r * r) - 2 * w * (R - r), 0);
  });
  it('a hexagonal skirt: a hexagonal hole, point or side up, the slit kept on the left', () => {
    const up: QuiltShape = { kind: 'hexSkirt', size: 36, hole: 5, slit: 1, at: [0, 0] };
    const side = { ...up, turned: true };
    expect(otherWayUp(up)).toEqual({ names: ['Point up', 'Side up'], turned: false });
    const inside = (s: QuiltShape, p: Pt) => pointInPolygon(p, polygonOf(shapeOutline(s)));
    for (const s of [up, side]) {
      expect(shapeOutline(s).every((c) => c[0] !== 'A')).toBe(true);
      expect(inside(s, [-12, 0])).toBe(false);
      expect(inside(s, [-12, 0.8])).toBe(true);
      expect(inside(s, [-12, -0.8])).toBe(true);
      expect(inside(s, [0, 0])).toBe(false);
      expect(inside(s, [12, 0])).toBe(true);
    }
    expect(m(up).height).toBeCloseTo(36);
    expect(m(up).width).toBeCloseTo(36 * Math.cos(Math.PI / 6));
    expect(inside(up, [2.3, 0])).toBe(true);
    expect(m(side).height).toBeCloseTo(36 * Math.cos(Math.PI / 6));
    expect(m(side).width).toBeGreaterThan(35.5);
    expect(m(side).width).toBeLessThan(36);
    expect(inside(side, [2.3, 0])).toBe(false);
    expect(inside(side, [-17.9, 0])).toBe(false);
    expect(skirtOutside(side)).toHaveLength(6);
    expect(skirtOutside({ ...side, kind: 'treeSkirt' })).toBeNull();
  });
});

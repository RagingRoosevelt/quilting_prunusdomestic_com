// Borders round a quilt shape (spec 055 User Story 2): growing out from a straight outline,
// mitred at every corner; pieced styles along each side, corner pieces where the style has them;
// none on curves for now; a hexagonal tree skirt's round its outside, the slit through them.
import { describe, expect, it } from 'vitest';
import {
  flattenLoop,
  pathToSegs,
  pointInPolygon,
  signedArea,
  type Pt,
} from '@/model/geometry/path';
import { clipConvex } from '@/model/layout/clip';
import { BORDER_STYLE_NAMES } from '@/model/layout/borders';
import { shapeFrame } from '@/model/layout/shaped';
import { generateFor } from '@/model/layout/slots';
import type { Border, QuiltShape } from '@/model/schema/quilt';
import { borderBase, borderRings, inset, takesBorders } from '@/model/shape/borders';
import { measure } from '@/model/shape/measure';
import { grownSkirt, shapeOutline } from '@/model/shape/shape';
import { LAYOUTS, quiltOf, shapeOf } from './fixtures';

const pts = (path: Parameters<typeof pathToSegs>[0]) => flattenLoop(pathToSegs(path, [1, 1]), 1e-4);
const area = (p: readonly Pt[]) => Math.abs(signedArea(p as Pt[]));
const plain = (w: number, style: Border['style'] = 'long-horizontal'): Border => ({
  style,
  sides: [w, w, w, w],
});
const straight = LAYOUTS[0]![1];

describe('border rings', () => {
  it('grow out from the shape, innermost first', () => {
    const sq: Pt[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    const { rings, tooWide } = borderRings(sq, [1, 2]);
    expect(tooWide).toBeUndefined();
    // Border 1 against the blocks, border 2 round it: a 10 in square finishes at 16 in.
    expect(rings[0]!.inner).toEqual(sq);
    expect(rings[0]!.outer[0]).toEqual([-1, -1]);
    expect(rings[1]!.inner).toEqual(rings[0]!.outer);
    expect(rings[1]!.outer[0]).toEqual([-3, -3]);
    expect(rings[1]!.outer[2]).toEqual([13, 13]);
    expect(inset(sq, 6)).toBeNull();
  });
  it('stop at a border too wide for an inward corner', () => {
    const notch: Pt[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [6, 10],
      [6, 4],
      [4, 4],
      [4, 10],
      [0, 10],
    ];
    expect(borderRings(notch, [0.5]).tooWide).toBeUndefined();
    const r = borderRings(notch, [0.5, 3]);
    expect(r.tooWide).toBe(1);
    expect(r.rings).toHaveLength(1);
  });
});

describe('borders on shaped quilts', () => {
  it('go round straight shapes only, for now', () => {
    expect(takesBorders(shapeOf('circle'))).toBe(false);
    expect(takesBorders(shapeOf('treeSkirt'))).toBe(false);
    for (const k of ['regular', 'irregular', 'diamond45', 'diamond60', 'hexSkirt'] as const)
      expect(takesBorders(shapeOf(k)), k).toBe(true);
    // A circle's borders are kept in the file but not made.
    const g = generateFor({ ...quiltOf(straight, shapeOf('circle')), borders: [plain(2)] });
    expect(g.slots.some((s) => s.kind === 'border')).toBe(false);
    expect(g.edge).toEqual(g.shape!.outline);
  });

  it('plain borders are bands mitred at every corner, the finished edge round the last', () => {
    const shape = shapeOf('regular', [17, 23]);
    const q = { ...quiltOf(straight, shape), borders: [plain(2), plain(1, 'mitered')] };
    const g = generateFor(q);
    const pieces = g.slots.filter((s) => s.kind === 'border');
    expect(pieces).toHaveLength(12);
    expect(pieces.every((s) => s.id.startsWith('border:'))).toBe(true);
    // A hexagon (point up) grown by 3 in on every side: 6 in more across the flats.
    const m = g.shape!.measures;
    const done = measure(g.edge);
    expect(done.width).toBeCloseTo(m.width + 6);
    expect(done.height).toBeCloseTo(m.height + 6 / Math.cos(Math.PI / 6));
    const rings = pieces.reduce((a, s) => a + area(pts(s.outline)), 0);
    expect(rings).toBeCloseTo(done.area - m.area, 6);
    expect(g.bounds[0]).toBeLessThan(0);
  });

  it('long horizontal and long vertical butt at every corner, the level or upright side through', () => {
    const box = (p: readonly Pt[]) => {
      const xs = p.map((q) => q[0]);
      const ys = p.map((q) => q[1]);
      return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    };
    const pieces = (shape: QuiltShape, style: Border['style']) =>
      generateFor({ ...quiltOf(straight, shape), borders: [plain(2, style)] })
        .slots.filter((s) => s.kind === 'border')
        .map((s) => pts(s.outline));
    // A square turned level: as on a rectangle.
    const sq = shapeOf('regular', [17, 23], { sides: 4, turned: true });
    const side = box(borderBase(sq, shapeFrame(sq).middle)!)[0]!;
    const sizes = (style: Border['style']) =>
      pieces(sq, style)
        .map((p) => box(p).map((v) => +v.toFixed(6)))
        .sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
    const [S, W] = [+side.toFixed(6), +(side + 4).toFixed(6)];
    expect(sizes('long-horizontal')).toEqual([
      [2, S],
      [2, S],
      [W, 2],
      [W, 2],
    ]);
    expect(sizes('long-vertical')).toEqual([
      [2, W],
      [2, W],
      [S, 2],
      [S, 2],
    ]);
    // Corners where a piece runs straight from the shape's corner to the border's: mitred ones.
    const mitres = (shape: QuiltShape, style: Border['style']) => {
      const base = borderBase(shape, shapeFrame(shape).middle)!;
      const outer = inset(base, -2)!;
      const near = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
      return base.filter((V, j) =>
        pieces(shape, style).some((p) =>
          p.some((q, k) => {
            const r = p[(k + 1) % p.length]!;
            return (near(q, V) && near(r, outer[j]!)) || (near(r, V) && near(q, outer[j]!));
          }),
        ),
      ).length;
    };
    // A hexagon point up, Long vertical: its upright sides run through; the slanted ones end flush
    // with their lines, so none reaches past the hexagon's sides. Every corner butts, the points
    // too (both sides leaning alike: the side reaching it going clockwise runs through).
    const hex = shapeOf('regular', [17, 23]);
    const base = borderBase(hex, shapeFrame(hex).middle)!;
    const [x0, x1] = [Math.min(...base.map((p) => p[0])), Math.max(...base.map((p) => p[0]))];
    const lv = pieces(hex, 'long-vertical');
    const upright = lv.filter((p) => box(p)[0]! < 2 + 1e-6);
    expect(upright).toHaveLength(2);
    for (const p of lv.filter((q) => !upright.includes(q)))
      for (const [x] of p) expect(x > x0 - 1e-6 && x < x1 + 1e-6).toBe(true);
    expect(pieces(hex, 'long-horizontal')).not.toEqual(lv);
    // A diamond's sides all lean alike: a pinwheel, whichever long style. A notched polygon's
    // inward corners butt too, its bands still filling the ring.
    const dia = shapeOf('diamond60', [17, 23]);
    expect(pieces(dia, 'long-horizontal')).toEqual(pieces(dia, 'long-vertical'));
    const notch = shapeOf('irregular', [17, 23], {
      corners: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [0.1, 0.5],
        [0.1, 0],
        [-0.1, 0],
        [-0.1, 0.5],
        [-0.5, 0.5],
      ],
    });
    for (const shape of [hex, dia, notch, sq]) {
      const m = borderBase(shape, shapeFrame(shape).middle)!.length;
      expect(mitres(shape, 'mitered'), shape.kind).toBe(m);
      for (const style of ['long-horizontal', 'long-vertical'] as const) {
        expect(mitres(shape, style), `${shape.kind} ${style}`).toBe(0);
        const g = generateFor({ ...quiltOf(straight, shape), borders: [plain(2, style)] });
        const sum = pieces(shape, style).reduce((a, p) => a + area(p), 0);
        expect(sum, `${shape.kind} ${style}`).toBeCloseTo(
          measure(g.edge).area - g.shape!.measures.area,
          6,
        );
      }
    }
  });

  it('every border style fills its ring round a hexagon and a diamond: no gaps, no overlaps', () => {
    for (const kind of ['regular', 'diamond60'] as const) {
      const shape: QuiltShape = shapeOf(kind, [17, 23]);
      const base = borderBase(shape, shapeFrame(shape).middle)!;
      const outer = inset(base, -3)!;
      for (const style of Object.keys(BORDER_STYLE_NAMES) as Border['style'][]) {
        const g = generateFor({ ...quiltOf(straight, shape), borders: [plain(3, style)] });
        const pieces = g.slots.filter((s) => s.kind === 'border').map((s) => pts(s.outline));
        const name = `${kind} ${style}`;
        expect(pieces.length, name).toBeGreaterThan(0);
        const sum = pieces.reduce((a, p) => a + area(p), 0);
        const ring = area(outer) - area(base);
        expect(Math.abs(sum - ring) / ring, name).toBeLessThan(1e-6);
        // Each piece inside the finished edge and outside the shape.
        for (const p of pieces) {
          expect(area(clipConvex(p, outer)), name).toBeCloseTo(area(p), 6);
          expect(area(clipConvex(p, base)), name).toBeCloseTo(0, 6);
        }
        expect(measure(g.edge).area, name).toBeCloseTo(area(outer), 6);
      }
    }
  });

  it('square corners take the style’s corner piece; other corners one wedge', () => {
    const sq = shapeOf('regular', [17, 23], { sides: 4 });
    const g = generateFor({
      ...quiltOf(straight, sq),
      borders: [plain(2, 'tile-on-point-corners')],
    });
    const corners = g.slots.filter((s) => s.id.startsWith('border:1:corner:'));
    expect(corners).toHaveLength(4 * 5);
    const hex = shapeOf('regular', [17, 23]);
    const h = generateFor({
      ...quiltOf(straight, hex),
      borders: [plain(2, 'tile-on-point-corners')],
    });
    expect(h.slots.filter((s) => s.id.startsWith('border:1:corner:'))).toHaveLength(6);
  });

  it("go round a hexagonal tree skirt's outside, the slit running out through them", () => {
    const skirt = shapeOf('hexSkirt', [17, 23]);
    const g = generateFor({ ...quiltOf(straight, skirt), borders: [plain(2), plain(1)] });
    const { middle, measures } = shapeFrame(skirt);
    // The finished skirt is the keyhole in the hexagon grown by 3 in, side up.
    expect(measure(g.edge).height).toBeCloseTo(measures.height + 6);
    expect(measure(g.edge).area).toBeCloseTo(
      measure(shapeOutline(grownSkirt(skirt, 3), middle)).area,
    );
    const at = (x: number, y: number): Pt => [middle[0] + x, middle[1] + y];
    const half = measures.width / 2;
    const inBorder = (p: Pt) =>
      g.slots.some((s) => s.kind === 'border' && pointInPolygon(p, pts(s.outline)));
    expect(inBorder(at(-half - 1.5, 0))).toBe(false); // the slit, through the borders
    expect(inBorder(at(-half - 1.5, 2))).toBe(true); // the border beside it
    expect(inBorder(at(0, 0))).toBe(false); // the hole, as it was
    // The borders are the finished skirt less the shape: the slit's strip through them left out,
    // and no piece reaching into it (not even a zero-width spur along the cut).
    const pieces = g.slots.filter((s) => s.kind === 'border').map((s) => pts(s.outline));
    const sum = pieces.reduce((a, p) => a + area(p), 0);
    expect(sum).toBeCloseTo(measure(g.edge).area - measures.area, 6);
    for (const p of pieces)
      for (const [x, y] of p)
        expect(Math.abs(y - middle[1]) > 0.49 || x > middle[0] - 2.5, `${x}, ${y}`).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import {
  insideShare,
  isTurned,
  measure,
  normalize,
  otherWayUp,
  outline,
  regularCorners,
  setCornerAngle,
  setSideLength,
  sidesTable,
  sweepThrough,
  toQuilt,
  toUnit,
  type QuiltShape,
} from '@/dev/shapes/shape';
import type { Pt } from '@/model/geometry/path';

const base: QuiltShape = { kind: 'circle', sides: 6, size: 40, turn: 0, center: [50, 50] };

describe('quilt shapes', () => {
  it('a 40 in circle measures 40 across, π × 40 round', () => {
    const m = measure(outline(base));
    expect(m.width).toBeCloseTo(40, 1);
    expect(m.around).toBeCloseTo(Math.PI * 40, 0);
  });
  it('a 60° diamond is as wide as tan 30° of its length', () => {
    const m = measure(outline({ ...base, kind: 'diamond60' }));
    expect(m.height).toBeCloseTo(40);
    expect(m.width).toBeCloseTo(40 * Math.tan(Math.PI / 6));
  });
  it('the other way up: diamonds lie across, a hexagon stands on a side, a circle has none', () => {
    expect(otherWayUp(base)).toBeNull();
    const across = (s: QuiltShape) => measure(outline(otherWayUp(s)!.other));
    const d = across({ ...base, kind: 'diamond60' });
    expect(d.width).toBeCloseTo(40);
    expect(d.height).toBeCloseTo(40 * Math.tan(Math.PI / 6));
    // Point up: corners at the top and bottom; side up: a flat top as wide as a side (half across).
    const hex = { ...base, kind: 'regular' as const, sides: 6 };
    expect(measure(outline(hex)).height).toBeCloseTo(40);
    const h = across(hex);
    expect(h.width).toBeCloseTo(40);
    const top = outline(otherWayUp(hex)!.other)
      .filter((c) => c[0] !== 'Z')
      .map((c) => c[2])
      .filter((y) => Math.abs(y - (50 - h.height / 2)) < 1e-6);
    expect(top).toHaveLength(2);
    expect(isTurned({ ...hex, turn: 30 })).toBe(true);
    expect(isTurned({ ...hex, turn: 360 })).toBe(false);
  });
  it('turns and moves round trip', () => {
    const s = { ...base, turn: 33 };
    const p: Pt = [0.2, -0.4];
    const q = toUnit(s, toQuilt(s, p));
    expect(q[0]).toBeCloseTo(0.2);
    expect(q[1]).toBeCloseTo(-0.4);
  });
  it('a regular hexagon table: equal sides, 120° corners; edits keep the others', () => {
    const c = regularCorners(6);
    const t = sidesTable(c, 40);
    for (const r of t) {
      expect(r.length).toBeCloseTo(20);
      expect(r.angle).toBeCloseTo(120);
    }
    const longer = setSideLength(c, 0, 30, 40);
    expect(sidesTable(longer, 40)[0]!.length).toBeCloseTo(30);
    const wider = setCornerAngle(c, 2, 100);
    expect(sidesTable(wider, 1)[2]!.angle).toBeCloseTo(100);
  });
  it('a square fully inside counts 1, half outside about 0.5', () => {
    const shape: Pt[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    const sq = (x: number): Pt[] => [
      [x, 2],
      [x + 4, 2],
      [x + 4, 6],
      [x, 6],
    ];
    expect(insideShare(sq(2), shape)).toBe(1);
    expect(insideShare(sq(8), shape)).toBeCloseTo(0.5);
  });
  it('an arc through the pointer bulges toward it', () => {
    const a: Pt = [0, 0];
    const b: Pt = [10, 0];
    expect(Math.abs(sweepThrough(a, b, [5, 5]))).toBeCloseTo(180, 0);
    expect(Math.sign(sweepThrough(a, b, [5, 2]))).toBe(-Math.sign(sweepThrough(a, b, [5, -2])));
  });
  it('custom paths are centered with their larger side 1', () => {
    const n = normalize([['M', 10, 10], ['L', 30, 10], ['L', 30, 20], ['Z']]);
    expect(n.drawn).toBe(20);
    expect(n.path[0]).toEqual(['M', -0.5, -0.25]);
  });
});

describe('shape borders (prototype)', () => {
  it('moves a square in by a width, either winding, and refuses one too wide', async () => {
    const { inset } = await import('@/dev/shapes/shape');
    const sq: [number, number][] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    expect(inset(sq, 2)).toEqual([
      [2, 2],
      [8, 2],
      [8, 8],
      [2, 8],
    ]);
    const back = inset(sq.slice().reverse(), 2)!;
    expect(back.map(([x, y]) => [Math.round(x), Math.round(y)])).toEqual([
      [2, 8],
      [8, 8],
      [8, 2],
      [2, 2],
    ]);
    expect(inset(sq, 6)).toBeNull();
  });

  it('grows borders out from the shape, innermost first', async () => {
    const { borderRings } = await import('@/dev/shapes/shape');
    const sq: [number, number][] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    const rings = borderRings(sq, [
      { width: 1, color: '#000' },
      { width: 2, color: '#fff' },
    ])!;
    // Border 1 against the blocks, border 2 round it: a 10 in square finishes at 16 in.
    expect(rings[0]!.inner).toEqual(sq);
    expect(rings[0]!.outer[0]).toEqual([-1, -1]);
    expect(rings[1]!.inner).toEqual(rings[0]!.outer);
    expect(rings[1]!.outer[0]).toEqual([-3, -3]);
    expect(rings[1]!.outer[2]).toEqual([13, 13]);
    // An inward corner closes up when a border is too wide for it.
    const notch: [number, number][] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [6, 10],
      [6, 4],
      [4, 4],
      [4, 10],
      [0, 10],
    ];
    expect(borderRings(notch, [{ width: 0.5, color: '#000' }])).not.toBeNull();
    expect(borderRings(notch, [{ width: 3, color: '#000' }])).toBeNull();
  });
});

describe('layout under the shape (prototype)', () => {
  it('grows to cover the shape whatever the block size', async () => {
    const { readFileSync } = await import('node:fs');
    const { parseProject } = await import('@/model/io');
    const { placed, shapedBase, middleOf } = await import('@/dev/shapes/placed');
    const { generateFor } = await import('@/model/layout/slots');
    const { measure, outline } = await import('@/dev/shapes/shape');
    const r = await parseProject(readFileSync('public/demo/block-quilts.rrq', 'utf8'));
    if (!r.ok) throw new Error('demo');
    for (const q of r.doc.project.quilts.filter((x) => /point/i.test(x.layout.style)))
      for (const block of [2, 5, 14]) {
        const base = shapedBase(q, block);
        const shape = {
          kind: 'regular' as const,
          sides: 6,
          size: 77,
          turn: 0,
          center: middleOf(base),
        };
        const at = placed(base, shape, [], new Map());
        const [x0, y0, x1, y1] = generateFor(at.quilt).center;
        const b = measure(outline(at.shape)).box;
        expect([
          b[0] >= x0 - 1e-6,
          b[1] >= y0 - 1e-6,
          b[2] <= x1 + 1e-6,
          b[3] <= y1 + 1e-6,
        ]).toEqual([true, true, true, true]);
      }
  });
  it('is only as big as the shape needs, wherever the shape is', async () => {
    const { readFileSync } = await import('node:fs');
    const { parseProject } = await import('@/model/io');
    const { placed, shapedBase, middleOf } = await import('@/dev/shapes/placed');
    const { edgePieces, latticeOf } = await import('@/dev/shapes/grow');
    const { generateFor } = await import('@/model/layout/slots');
    const { insideShare, measure, outline, polygonOf } = await import('@/dev/shapes/shape');
    for (const file of ['block-quilts.rrq', 'temperature.rrq']) {
      const r = await parseProject(readFileSync(`public/demo/${file}`, 'utf8'));
      if (!r.ok) throw new Error('demo');
      for (const q of r.doc.project.quilts.filter((x) => 'cols' in x.layout)) {
        const base = shapedBase(q, null);
        const L = latticeOf(base);
        const m = middleOf(base);
        const name = q.notecard.name;
        // A 36 in topper, then moved off the base quilt: the same size of layout either way.
        for (const d of [0, 3.3, 250]) {
          const shape = {
            kind: 'circle' as const,
            sides: 6,
            size: 36,
            turn: 0,
            center: [m[0] + d, m[1] - d] as Pt,
          };
          const at = placed(base, shape, [], new Map());
          const [x0, y0, x1, y1] = generateFor(at.quilt).center;
          const b = measure(outline(at.shape)).box;
          expect(
            [b[0] >= x0 - 1e-6, b[1] >= y0 - 1e-6, b[2] <= x1 + 1e-6, b[3] <= y1 + 1e-6],
            name,
          ).toEqual([true, true, true, true]);
          // No setting triangle or corner inside the shape.
          const poly = polygonOf(outline(at.shape));
          for (const s of edgePieces(at.quilt, L) ?? [])
            expect(insideShare(polygonOf(s.outline), poly), `${name} ${s.id}`).toBeLessThan(1e-4);
          // At most the edge and a step or two of slack around the shape.
          const [sx, sy] = [L.step[0] * L.pitch[0], L.step[1] * L.pitch[1]];
          expect(x1 - x0 - (b[2] - b[0]), `${name} width`).toBeLessThan(
            L.edge[0] + L.edge[2] + sx + L.pitch[0] + 1e-6,
          );
          expect(y1 - y0 - (b[3] - b[1]), `${name} height`).toBeLessThan(
            L.edge[1] + L.edge[3] + sy + L.pitch[1] + 1e-6,
          );
        }
      }
    }
  });

  it('moving the shape keeps every block where it is in the design', async () => {
    const { readFileSync } = await import('node:fs');
    const { parseProject } = await import('@/model/io');
    const { placed, shapedBase, middleOf } = await import('@/dev/shapes/placed');
    const { generateFor } = await import('@/model/layout/slots');
    const { latticeOf } = await import('@/dev/shapes/grow');
    for (const [file, style] of [
      ['temperature.rrq', 'straight-set'],
      ['block-quilts.rrq', 'on-point'],
    ] as const) {
      const r = await parseProject(readFileSync(`public/demo/${file}`, 'utf8'));
      if (!r.ok) throw new Error('demo');
      const q = r.doc.project.quilts.find((x) => x.layout.style === style)!;
      const base = shapedBase(q, null);
      // On-Point repeats on the half diagonal too, so its windows may start on half steps.
      expect(latticeOf(base).diagonal).toBe(style === 'on-point');
      const m = middleOf(base);
      // What's in the space at each design point, from the window the shape lands on.
      const contents = (dx: number) => {
        const shape = {
          kind: 'regular' as const,
          sides: 6,
          size: 20,
          turn: 0,
          center: [m[0] + dx, m[1]] as Pt,
        };
        const at = placed(base, shape, [], new Map());
        const out = new Map<string, string>();
        for (const s of generateFor(at.quilt).slots) {
          const t = s.transform;
          const x = t[0] * 0.5 + t[2] * 0.5 + t[4] + at.origin[0];
          const y = t[1] * 0.5 + t[3] * 0.5 + t[5] + at.origin[1];
          out.set(
            `${Math.round(x * 8)},${Math.round(y * 8)}`,
            JSON.stringify(at.quilt.layers[0].slots[s.id] ?? null),
          );
        }
        return out;
      };
      const a = contents(0);
      let shared = 0;
      for (const dx of [1, 2.5, 7, 13, 31]) {
        const b = contents(dx);
        for (const [k, v] of b)
          if (a.has(k)) {
            shared++;
            expect(v, `${style} ${k}`).toBe(a.get(k));
          }
      }
      expect(shared).toBeGreaterThan(20);
    }
  });
});

describe('snap points from the layout (prototype)', () => {
  const load = async (file: string, style: string) => {
    const { readFileSync } = await import('node:fs');
    const { parseProject } = await import('@/model/io');
    const r = await parseProject(readFileSync(`public/demo/${file}`, 'utf8'));
    if (!r.ok) throw new Error('demo');
    return r.doc.project.quilts.find((x) => x.layout.style === style)!;
  };
  const has = (pts: Pt[], p: Pt) => pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6);

  it("every corner, side's middle and space's middle, sashing included", async () => {
    const { generateFor } = await import('@/model/layout/slots');
    const { layoutSnaps } = await import('@/dev/shapes/shape');
    // A month per row: 15.5 × 3 blocks with sashing all round.
    const { readFileSync } = await import('node:fs');
    const { parseProject } = await import('@/model/io');
    const r = await parseProject(readFileSync('public/demo/temperature.rrq', 'utf8'));
    if (!r.ok) throw new Error('demo');
    const sashed = r.doc.project.quilts.find(
      (x) => (x.layout as { sashBorder?: boolean }).sashBorder,
    )!;
    const gen = generateFor(sashed);
    const pts = layoutSnaps(gen.slots, gen.center);
    const box = (s: (typeof gen.slots)[number]) => {
      const t = s.transform;
      const at = (u: number, v: number): Pt => [
        t[0] * u + t[2] * v + t[4],
        t[1] * u + t[3] * v + t[5],
      ];
      return { at };
    };
    const block = gen.slots.find((s) => s.kind === 'block')!;
    const sash = gen.slots.find((s) => s.kind === 'sash')!;
    for (const s of [block, sash]) {
      const { at } = box(s);
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        [0.5, 0],
        [1, 0.5],
        [0.5, 1],
        [0, 0.5],
        [0.5, 0.5],
      ] as const)
        expect(has(pts, at(u, v)), `${s.kind} ${u},${v}`).toBe(true);
    }
    // Nothing from inside the blocks: no point strictly inside a block but its middle.
    const { at } = box(block);
    expect(has(pts, at(0.25, 0.25))).toBe(false);
  });

  it("a diamond space's corners are its outline's", async () => {
    const { generateFor } = await import('@/model/layout/slots');
    const { layoutSnaps } = await import('@/dev/shapes/shape');
    const q = await load('block-quilts.rrq', 'diamond-point');
    const g = generateFor(q);
    const pts = layoutSnaps(g.slots, g.center);
    const whole = g.slots.filter((s) => s.shape === 'diamond60' && s.outline.length <= 6);
    expect(whole.length).toBeGreaterThan(5);
    for (const s of whole)
      for (const c of s.outline)
        if (c[0] === 'M' || c[0] === 'L') expect(has(pts, [c[1], c[2]]), s.id).toBe(true);
  });
});

describe('whole blocks under the shape (prototype)', () => {
  // Owner, 2026-12-25: every space the shape touches is made whole and trimmed straight along the
  // outline; no gaps between the blocks and the border. Judged on layouts, before blocks are set.
  const layouts = async () => {
    const { readFileSync } = await import('node:fs');
    const { parseProject } = await import('@/model/io');
    const { shapedBase } = await import('@/dev/shapes/placed');
    const out = [];
    for (const file of ['block-quilts.rrq', 'temperature.rrq']) {
      const r = await parseProject(readFileSync(`public/demo/${file}`, 'utf8'));
      if (!r.ok) throw new Error('demo');
      for (const q of r.doc.project.quilts.filter((x) => 'cols' in x.layout))
        out.push({ name: q.notecard.name, base: shapedBase(q, null) });
    }
    return out;
  };
  const shapes = ['regular', 'circle', 'diamond60', 'diamond45', 'treeSkirt', 'hexSkirt'] as const;

  it('takes in every space the shape touches, whole', async () => {
    const { placed, middleOf } = await import('@/dev/shapes/placed');
    const { generateFor } = await import('@/model/layout/slots');
    const { insideShare, outline, polygonOf, spacePolygon } = await import('@/dev/shapes/shape');
    for (const { name, base } of await layouts())
      for (const kind of shapes)
        for (const turn of [0, 15]) {
          const shape = {
            kind,
            sides: 6,
            size: 77,
            turn,
            center: middleOf(base),
            hole: 5,
            slit: 1,
          };
          const at = placed(base, shape, [], new Map(), true);
          const g = generateFor(at.quilt);
          const [x0, y0, x1, y1] = g.center;
          const poly = polygonOf(outline(at.shape));
          for (const s of g.slots) {
            const p = spacePolygon(s);
            if (!p || insideShare(p, poly) < 1e-4) continue;
            for (const [x, y] of p)
              expect(
                x >= x0 - 1e-6 && y >= y0 - 1e-6 && x <= x1 + 1e-6 && y <= y1 + 1e-6,
                `${name} ${kind} ${turn}° ${s.id}`,
              ).toBe(true);
          }
        }
  });

  it('leaves no gap inside the shape', async () => {
    const { placed, middleOf } = await import('@/dev/shapes/placed');
    const { generateFor } = await import('@/model/layout/slots');
    const { cuts, measure, outline, polygonOf } = await import('@/dev/shapes/shape');
    const { signedArea } = await import('@/model/geometry/path');
    for (const { name, base } of await layouts())
      for (const [kind, sideUp] of [
        ...shapes.map((k) => [k, false] as const),
        ['hexSkirt', true] as const,
      ]) {
        const shape = {
          kind,
          sides: 6,
          size: 77,
          turn: 0,
          center: middleOf(base),
          hole: 5,
          slit: 1,
          sideUp,
        };
        const at = placed(base, shape, [], new Map(), true);
        const poly = polygonOf(outline(at.shape));
        const area = measure(outline(at.shape)).area;
        // What the spaces the shape touches cover of it, each trimmed to the outline.
        let covered = 0;
        for (const c of cuts(generateFor(at.quilt).slots, poly))
          if (c.share >= 1e-4) covered += c.share * Math.abs(signedArea(c.poly));
        // Exact areas; what is left is the circle drawn as a polygon.
        expect(Math.abs(area - covered) / area, `${name} ${kind}`).toBeLessThan(0.005);
      }
  });
});

describe('tree skirts (prototype)', () => {
  // Owner, 2026-12-29: 3.5 in per foot of tree plus 17 in, to the nearest 6 in or 15 cm; a 5 in
  // hole in the middle and a 1 in slit out to the left.
  it('sizes a skirt by the tree, in inches or centimetres', async () => {
    const { skirtSize } = await import('@/dev/shapes/shape');
    expect([3, 6, 7, 15].map((h) => skirtSize(h, 'in'))).toEqual([30, 36, 42, 72]);
    expect([1, 2, 5].map((h) => skirtSize(h, 'cm'))).toEqual([75, 105, 195]);
  });
  it('a 5 in hole and a 1 in slit, or 12.5 cm and 2 cm', async () => {
    const { skirtCutout } = await import('@/dev/shapes/shape');
    expect(skirtCutout('in')).toEqual({ hole: 5, slit: 1 });
    expect(skirtCutout('cm')).toEqual({ hole: 12.5, slit: 2 });
  });
  it('cuts a keyhole: a hole in the middle and a slit out to the left, bound all round', async () => {
    const { measure, outline, polygonOf } = await import('@/dev/shapes/shape');
    const { pointInPolygon } = await import('@/model/geometry/path');
    const skirt = { ...base, kind: 'treeSkirt' as const, size: 36, center: [0, 0] as Pt };
    const cut = { ...skirt, hole: 5, slit: 1 };
    const poly = polygonOf(outline(cut), 0.01);
    const inside = (p: Pt) => pointInPolygon(p, poly);
    expect(inside([0, 0])).toBe(false); // the hole
    expect(inside([-10, 0])).toBe(false); // the slit
    expect(inside([-10, 0.8])).toBe(true); // beside it
    expect(inside([10, 0])).toBe(true); // across from it
    expect(inside([0, 3])).toBe(true); // just past the hole
    const m = measure(outline(cut));
    expect(m.width).toBeCloseTo(36, 1);
    expect(m.height).toBeCloseTo(36, 1);
    // Round the outside and the hole, less the slit's width, and both sides of the slit.
    const [R, r, w] = [18, 2.5, 0.5];
    const around =
      R * (2 * Math.PI - 2 * Math.asin(w / R)) +
      r * (2 * Math.PI - 2 * Math.asin(w / r)) +
      2 * (Math.sqrt(R * R - w * w) - Math.sqrt(r * r - w * w));
    expect(m.around).toBeCloseTo(around, 0);
    // The ring less the slit's strip, to within the outline drawn as short straight lines.
    expect(Math.abs(m.area - (Math.PI * (R * R - r * r) - 2 * w * (R - r)))).toBeLessThan(1.5);
  });
  it('a hexagonal skirt: a hexagonal hole, point or side up, the slit kept on the left', async () => {
    const { measure, otherWayUp, outline, polygonOf } = await import('@/dev/shapes/shape');
    const { pointInPolygon } = await import('@/model/geometry/path');
    const up = {
      ...base,
      kind: 'hexSkirt' as const,
      size: 36,
      center: [0, 0] as Pt,
      hole: 5,
      slit: 1,
    };
    const o = otherWayUp(up)!;
    expect([o.names, o.turned]).toEqual([['Point up', 'Side up'], false]);
    const side = o.other;
    expect(side.sideUp).toBe(true);
    expect(side.turn).toBe(0);
    expect(otherWayUp(side)!.turned).toBe(true);
    expect(otherWayUp(side)!.other.sideUp).toBe(false);
    expect(otherWayUp({ ...up, kind: 'treeSkirt' })).toBeNull();
    const inside = (s: QuiltShape, p: Pt) => pointInPolygon(p, polygonOf(outline(s), 0.01));
    for (const s of [up, side]) {
      // All straight: the hole is a hexagon too.
      expect(outline(s).every((c) => c[0] !== 'A')).toBe(true);
      // The slit where it was, out to the left.
      expect(inside(s, [-12, 0])).toBe(false);
      expect(inside(s, [-12, 0.8])).toBe(true);
      expect(inside(s, [-12, -0.8])).toBe(true);
      expect(inside(s, [0, 0])).toBe(false);
      expect(inside(s, [12, 0])).toBe(true);
    }
    // Point up: corners top and bottom, a side on the left and right (the hole's at 2.17 in).
    const m = measure(outline(up));
    expect(m.height).toBeCloseTo(36);
    expect(m.width).toBeCloseTo(36 * Math.cos(Math.PI / 6));
    expect(inside(up, [2.3, 0])).toBe(true);
    // Side up: corners left and right (the slit cuts the left one's tip), flat top and bottom.
    const n = measure(outline(side));
    expect(n.height).toBeCloseTo(36 * Math.cos(Math.PI / 6));
    expect(n.width).toBeGreaterThan(35.5);
    expect(n.width).toBeLessThan(36);
    expect(inside(side, [2.3, 0])).toBe(false);
    expect(inside(side, [-17.9, 0])).toBe(false);
  });
  it("borders go round a hexagonal skirt's outside, the slit running through them", async () => {
    const { borderRings, grownSkirt, measure, outline, polygonOf, skirtOutside } =
      await import('@/dev/shapes/shape');
    const { pointInPolygon } = await import('@/model/geometry/path');
    const side = {
      ...base,
      kind: 'hexSkirt' as const,
      size: 36,
      center: [0, 0] as Pt,
      hole: 5,
      slit: 1,
      sideUp: true,
    };
    expect(skirtOutside({ ...side, kind: 'treeSkirt' })).toBeNull();
    const out = skirtOutside(side)!;
    expect(out).toHaveLength(6);
    // A 2 in and a 1 in border: the finished skirt is the keyhole in the hexagon grown by 3 in.
    const rings = borderRings(out, [
      { width: 2, color: '#000' },
      { width: 1, color: '#fff' },
    ])!;
    const done = outline(grownSkirt(side, 3));
    const ys = rings[1]!.outer.map((p) => p[1]);
    expect(measure(done).height).toBeCloseTo(Math.max(...ys) - Math.min(...ys));
    expect(measure(done).height).toBeCloseTo(36 * Math.cos(Math.PI / 6) + 6);
    const inside = (p: Pt) => pointInPolygon(p, polygonOf(done, 0.01));
    expect(inside([-19.5, 0])).toBe(false); // the slit, through the borders
    expect(inside([-19.5, 0.8])).toBe(true); // the border beside it
    expect(inside([0, 0])).toBe(false); // the hole, as it was
  });
});

describe('turning the layout under the shape (prototype)', () => {
  it('turns a path about a point the way a shape turns, arcs kept', async () => {
    const { turnPath, toQuilt, outline, measure } = await import('@/dev/shapes/shape');
    const shape = {
      kind: 'diamond60' as const,
      sides: 6,
      size: 40,
      turn: 10,
      center: [5, 7] as Pt,
    };
    // A shape turned −30° on a layout turned 30° shows as the shape turned 0°... and back again.
    const onLayout = outline({ ...shape, turn: shape.turn - 30 });
    const shown = turnPath(onLayout, 30, shape.center);
    const upright = outline(shape);
    const pts = (p: typeof shown) =>
      p
        .filter((c) => c[0] === 'M' || c[0] === 'L')
        .map((c) => [+c[1].toFixed(6), +c[2].toFixed(6)]);
    expect(pts(shown)).toEqual(pts(upright));
    expect(toQuilt(shape, [0, 0])).toEqual(shape.center);
    // A circle's arcs keep their sweep: same size round.
    const circle = outline({ ...shape, kind: 'circle' });
    expect(measure(turnPath(circle, 33, [0, 0])).around).toBeCloseTo(measure(circle).around, 6);
  });
});

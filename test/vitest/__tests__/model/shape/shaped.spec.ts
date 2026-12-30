// Quilt shapes on the layout (spec 055): every space the shape touches made whole and cut to it,
// no gaps (owner, 2026-12-25), ids from the design so blocks stay with the layout, and blocks the
// shape no longer covers kept, hidden (owner, 2026-12-29).
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { flattenLoop, pathToSegs, signedArea } from '@/model/geometry/path';
import { applyLayout, generateFor, reconcile } from '@/model/layout/slots';
import { coveredCount, designId, spacesNear } from '@/model/layout/shaped';
import { parseProject, serializeProject } from '@/model/io';
import { createProject } from '@/model/new-project';
import type { HorizontalLayout, SlotContent } from '@/model/schema/quilt';
import { snapPoints, spacePolygon } from '@/model/shape/snap';
import { KINDS, LAYOUTS, quiltOf, shapeOf } from './fixtures';

const area = (path: Parameters<typeof pathToSegs>[0]) =>
  Math.abs(signedArea(flattenLoop(pathToSegs(path, [1, 1]), 1e-4)));

describe('whole blocks under the shape', () => {
  it('covers the shape with no gaps, each touched space kept whole', () => {
    for (const [name, layout] of LAYOUTS)
      for (const kind of KINDS)
        for (const turned of [false, true]) {
          const q = quiltOf(layout, shapeOf(kind, [17, 23], { turned }));
          const g = generateFor(q);
          const shapeArea = g.shape!.measures.area;
          const covered = g.slots.reduce((s, x) => s + area(x.outline), 0);
          // Spaces cut to the outline add up to the shape (to within the circle's flattening).
          expect(Math.abs(covered - shapeArea) / shapeArea, `${name} ${kind}`).toBeLessThan(1e-3);
          expect(g.trim).toBe(true);
          expect(g.center[0]).toBe(0);
          for (const s of g.slots) {
            const whole = spacePolygon(s);
            if (whole) expect(Math.abs(signedArea(whole)), s.id).toBeGreaterThan(0);
          }
        }
  });
  it('turning the layout keeps the shape where it is and covers it still', () => {
    for (const [name, layout] of LAYOUTS) {
      const shape = shapeOf('regular', [17, 23]);
      const flat = generateFor(quiltOf(layout, shape));
      const turned = generateFor(quiltOf({ ...layout, flow: 30 } as typeof layout, shape));
      expect(turned.center, name).toEqual(flat.center);
      const covered = turned.slots.reduce((s, x) => s + area(x.outline), 0);
      expect(Math.abs(covered - turned.shape!.measures.area) / covered, name).toBeLessThan(1e-3);
    }
  });
});

describe('ids from the design', () => {
  it('a space keeps its id as the shape moves, negative indices too', () => {
    const layout = LAYOUTS[0]![1];
    const at = (x: number, y: number) => generateFor(quiltOf(layout, shapeOf('circle', [x, y])));
    const a = at(30, 30);
    const b = at(30 + 6, 30);
    const where = (g: typeof a, id: string) => g.slots.find((s) => s.id === id)!.transform;
    // The block at r3c4 moved 6 in left on the quilt when the shape moved 6 in right on the layout.
    const ta = where(a, 'b:r3c4');
    const tb = where(b, 'b:r3c4');
    expect(tb[4]).toBeCloseTo(ta[4] - 6);
    expect(tb[5]).toBeCloseTo(ta[5]);
    // Far up and left of the design's origin.
    const c = at(-40, -40);
    expect(c.slots.some((s) => /^b:r-\d+c-\d+$/.test(s.id))).toBe(true);
    expect(c.slots.every((s) => designId(s.id))).toBe(true);
  });
  it('keeps checkerboard alternates with the layout', () => {
    const g = generateFor(quiltOf(LAYOUTS[0]![1], shapeOf('circle', [-13, -7])));
    for (const s of g.slots) {
      const [, r, c] = /^b:r(-?\d+)c(-?\d+)$/.exec(s.id)!;
      expect(s.alt).toBe((((Number(r) + Number(c)) % 2) + 2) % 2);
    }
  });
  it('counts the columns and rows it covers', () => {
    const g = generateFor(quiltOf(LAYOUTS[0]![1], shapeOf('regular', [18, 18], { size: 24 })));
    expect(coveredCount(g.slots)).toEqual([4, 4]);
  });
});

describe('hidden blocks', () => {
  const content: SlotContent = { block: 'b1', coloring: 'c1', rotation: 0, flip: false };
  it('keeps blocks the shape no longer covers, through a layout change and a save', async () => {
    const layout = LAYOUTS[0]![1] as HorizontalLayout;
    const q0 = quiltOf(layout, shapeOf('circle', [18, 18], { size: 20 }));
    const far = 'b:r12c12';
    const q = produce(q0, (d) => {
      d.layers[0].slots['b:r2c2'] = content;
      d.layers[0].slots[far] = content;
    });
    expect(generateFor(q).slots.some((s) => s.id === far)).toBe(false);
    expect(reconcile(q, { ...layout, block: [6, 6] }, []).dropped).toEqual([]);
    const after = applyLayout(q, { ...layout, sash: [1, 1] }, []);
    expect(after.layers[0].slots[far]).toEqual(content);
    // Moved over it: there again.
    const moved = produce(after, (d) => void (d.shape!.at = [12 * 7, 12 * 7]));
    expect(generateFor(moved).slots.some((s) => s.id === far)).toBe(true);
    // Saved and opened.
    const doc = produce(
      createProject('P', 'in'),
      (d) => void d.project.quilts.push(after as never),
    );
    const r = await parseProject(serializeProject(doc));
    expect(r.ok && r.doc.project.quilts[0]!.layers[0].slots[far]).toEqual(content);
  });
  it('drops them as before once the shape is switched off', () => {
    const layout = LAYOUTS[0]![1];
    const q = produce(quiltOf(layout, { ...shapeOf('circle'), off: true }), (d) => {
      d.layers[0].slots['b:r40c40'] = content;
    });
    expect(reconcile(q, layout, []).dropped).toEqual(['b:r40c40']);
  });
});

describe('snap points', () => {
  it("are the layout's corners, side middles and space middles near the shape", () => {
    const layout = LAYOUTS[1]![1]; // 6 in blocks, 1 in sashing
    const pts = snapPoints(spacesNear(layout, [20, 20], 10));
    const has = (x: number, y: number) =>
      pts.some((p) => Math.abs(p[0] - x) < 1e-6 && Math.abs(p[1] - y) < 1e-6);
    expect(has(14, 14)).toBe(true); // a block's corner
    expect(has(17, 17)).toBe(true); // its middle
    expect(has(20.5, 17)).toBe(true); // the sash beside it, its middle
    expect(has(15.5, 15.5)).toBe(false); // inside a block, not a point
  });
});

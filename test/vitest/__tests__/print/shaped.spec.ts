// Printing a shaped quilt (spec 055 User Story 3): border bands cut as strips, a tree skirt's slit
// through the borders, edge cutting templates for the blocks the outline trims.
import { describe, expect, it } from 'vitest';
import { builtinItems } from '@/content/starter';
import { generateFor } from '@/model/layout/slots';
import { ensureSlotContent } from '@/model/plain';
import { edgeTemplates } from '@/model/print/edges';
import { quiltPieces } from '@/model/print/pieces';
import { area } from '@/model/print/polygon';
import { PRINT_DEFAULTS } from '@/model/print/prefs';
import { cutFor } from '@/model/print/rotary';
import type { Border, QuiltShape } from '@/model/schema/quilt';
import { loops } from '@/model/geometry/path';
import { fixture } from '../model/helpers';
import { shapeOf } from '../model/shape/fixtures';

const star = () => builtinItems().blocks.find((b) => b.id === 'rrquilts.ohio-star')!;

/** A 4 × 4 straight set of 9 in Ohio Stars under `shape`, every space and border piece filled. */
function shaped(shape: QuiltShape, borders: Border[] = []) {
  const doc = structuredClone(fixture());
  doc.project.blocks.push(structuredClone(star()));
  const q = doc.project.quilts[0]!;
  q.layout = {
    style: 'straight-set',
    cols: 4,
    rows: 4,
    block: [9, 9],
    sash: [0, 0],
    sashBorder: false,
  };
  q.borders = borders;
  q.shape = shape;
  const g = generateFor(q);
  const set = { block: star().id, coloring: star().colorings[0]!.id, rotation: 0 as const };
  q.layers[0].slots = Object.fromEntries(
    g.slots.filter((s) => s.kind === 'block').map((s) => [s.id, { ...set, flip: false }]),
  );
  const quilt = ensureSlotContent(
    q,
    g.slots.filter((s) => s.kind === 'border').map((s) => s.id),
  );
  doc.project.quilts[0] = quilt;
  return { doc, quilt, g };
}
const band = (w: number, style: Border['style'] = 'long-horizontal'): Border => ({
  style,
  sides: [w, w, w, w],
});

describe('printing a shaped quilt', () => {
  it('cuts plain borders round a shape as strips, their ends trimmed after sewing', () => {
    const { doc, quilt } = shaped(shapeOf('regular', [18, 18]), [band(2), band(1, 'mitered')]);
    const pieces = quiltPieces(doc, quilt, 'plain').filter((p) => p.band);
    expect(pieces).toHaveLength(12);
    for (const p of pieces) {
      const c = cutFor(p, 0.25, 0.125, 2);
      expect(c.kind).toBe('strip');
      // As wide as its border plus seams; long enough for the piece, its seams and the slack.
      expect([1, 2].some((w) => Math.abs(w - c.finished[1]) < 1e-9)).toBe(true);
      expect(c.cut[1]).toBeCloseTo(c.finished[1] + 0.5);
      expect(c.cut[0]).toBeGreaterThan(c.finished[0] + 2);
    }
    // A square shape's butted bands are rectangles: cut as rectangles, as on a rectangle quilt.
    const sq = shaped(shapeOf('regular', [18, 18], { sides: 4, turned: true }), [band(2)]);
    const kinds = quiltPieces(sq.doc, sq.quilt, 'plain').map((p) => cutFor(p, 0.25, 0).kind);
    expect(kinds).toEqual(['rect', 'rect', 'rect', 'rect']);
  });

  it("splits a border piece a tree skirt's slit runs through into its two parts", () => {
    // Point up, the slit runs out through the middle of its left side's bands.
    const up = shaped({ ...shapeOf('hexSkirt', [18, 18]), turned: false }, [band(2)]);
    const cut = up.g.slots.filter((s) => s.kind === 'border' && loops(s.outline).length > 1);
    expect(cut).toHaveLength(1);
    const parts = quiltPieces(up.doc, up.quilt, undefined, cut);
    expect(parts).toHaveLength(2);
    expect(parts.every((p) => p.band && cutFor(p, 0.25, 0).kind !== 'template')).toBe(true);
    // Side up, it runs out through a corner: the bands meet there on the mitre and end at the slit.
    const side = shaped(shapeOf('hexSkirt', [18, 18]), [band(2)]);
    expect(side.g.slots.every((s) => loops(s.outline).length === 1)).toBe(true);
    const strips = quiltPieces(side.doc, side.quilt, 'plain').map((p) => cutFor(p, 0.25, 0));
    expect(strips.every((c) => c.kind === 'strip' && c.finished[1] > 2 - 1e-6)).toBe(true);
  });

  it('makes an edge cutting template for each block the outline trims, alike ones shared', () => {
    const { doc, quilt, g } = shaped(shapeOf('circle', [18, 18], { size: 30 }));
    const list = edgeTemplates(doc, quilt, 0.25, g);
    // A 30 in circle in the middle of 4 × 4 nine-inch blocks: the 12 round the outside are
    // trimmed (the 4 in the middle aren't).
    const trimmed = list.flatMap((t) => t.slots);
    expect(trimmed).toHaveLength(12);
    expect(new Set(trimmed).size).toBe(12);
    expect(list.map((t) => t.letter)).toEqual(list.map((_, i) => `E${i + 1}`));
    for (const t of list) {
      // In the block's frame (its design size): the whole block, what's kept inside it, more with
      // its seam allowance.
      const whole = t.block.size[0] * t.block.size[1];
      expect(area(t.outline)).toBeCloseTo(whole);
      expect(area(t.finished)).toBeLessThan(whole);
      expect(area(t.keep)).toBeGreaterThan(area(t.finished));
      expect(area(t.keep)).toBeLessThanOrEqual(whole * (1 + 1e-9));
      expect(t.cut.length).toBeGreaterThan(0);
      expect(t.seams.length).toBeGreaterThan(4);
    }
    // No two blocks sit alike against a circle: one template each. A 30 in square's sides cut the
    // blocks along them alike: 2 of each side's 4 share one (4 shared, 4 corners).
    expect(list.every((t) => t.slots.length === 1)).toBe(true);
    const sq = shaped(
      shapeOf('regular', [18, 18], { sides: 4, turned: true, size: 30 * Math.SQRT2 }),
    );
    const square = edgeTemplates(sq.doc, sq.quilt, 0.25, sq.g);
    expect(square.flatMap((t) => t.slots)).toHaveLength(12);
    expect(square.map((t) => t.slots.length).sort()).toEqual([1, 1, 1, 1, 2, 2, 2, 2]);
    // A quilt without a shape has none.
    const plain = structuredClone(quilt);
    delete plain.shape;
    expect(edgeTemplates(doc, plain, 0.25)).toEqual([]);
  });

  it('prints edge cutting templates as their own section', () => {
    expect(PRINT_DEFAULTS.quiltSections).toContain('edges');
  });
});

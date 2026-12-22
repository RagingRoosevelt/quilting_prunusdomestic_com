import { describe, expect, it } from 'vitest';
import { addStarterContent } from '@/content/starter';
import { applyTool, setSpan, type ToolState } from '@/editor/actions';
import type { Space } from '@/editor/scope';
import { allPatches } from '@/model/blocks/patches';
import { paint, resolveColoring } from '@/model/coloring';
import { castDraft, produce } from 'immer';
import { mul, orient, type M } from '@/render/affine';
import { convertLayout, generateFor, generateSlots } from '@/model/layout/slots';
import { spanIndex, spanOf } from '@/model/layout/spans';
import { PLAIN_BLOCK } from '@/model/plain';
import { createProject } from '@/model/new-project';
import { expectFast } from '../timing';
import type { RrqDoc } from '@/model/schema/project';

function setup() {
  let doc = addStarterContent(createProject());
  doc = {
    ...doc,
    project: {
      ...doc.project,
      quilts: [
        {
          id: 'q',
          notecard: { name: 'Q' },
          layout: {
            style: 'straight-set',
            cols: 2,
            rows: 2,
            block: [10, 10],
            sash: [1, 1],
            sashBorder: false,
          },
          borders: [{ style: 'long-horizontal', sides: [2, 2, 2, 2] }],
          colorings: {},
          layers: [
            { visible: true, slots: {}, items: [] },
            { visible: true, items: [] },
            { visible: true, items: [] },
          ],
        },
      ],
    },
  };
  const ids = generateSlots(doc.project.quilts[0]!.layout, doc.project.quilts[0]!.borders).slots;
  const byName = (n: string) => doc.project.blocks.find((b) => b.notecard.name === n)!;
  const color = (n: string) => doc.project.palette.colors.find((c) => c.notecard.name === n)!.id;
  return { doc, ids, byName, color };
}
const run = (doc: RrqDoc, ids: readonly Space[], slotId: string, s: ToolState, patchId?: string) =>
  applyTool(doc, 'q', ids, { slotId, ...(patchId ? { patchId } : {}) }, s);
const q = (doc: RrqDoc) => doc.project.quilts[0]!;

describe('editor actions', () => {
  it('sets a block in all spaces, then another in alternate spaces', () => {
    const { doc, ids, byName } = setup();
    const a = byName('Ohio Star').id;
    const b = byName('Nine Patch').id;
    let d = run(doc, ids, 'b:r1c1', { tool: 'set', scope: 'all', block: a, color: null }).doc!;
    d = run(d, ids, 'b:r1c2', { tool: 'set', scope: 'alternate', block: b, color: null }).doc!;
    const slots = q(d).layers[0].slots;
    expect(slots['b:r1c1']!.block).toBe(a);
    expect(slots['b:r2c2']!.block).toBe(a);
    expect(slots['b:r1c2']!.block).toBe(b);
    expect(slots['b:r2c1']!.block).toBe(b);
    // New placements follow the block's default coloring.
    const star = byName('Ohio Star');
    expect(q(d).colorings[slots['b:r1c1']!.coloring]).toEqual({
      base: star.colorings[0]!.id,
      fills: {},
    });
    expect(resolveColoring(q(d).colorings[slots['b:r1c1']!.coloring], star)!.fills).toEqual(
      star.colorings[0]!.fills,
    );
    expect(Object.keys(q(d).colorings)).toHaveLength(2);
  });

  it('rotates and flips placements of the same block', () => {
    const { doc, ids, byName } = setup();
    let d = run(doc, ids, 'b:r1c1', {
      tool: 'set',
      scope: 'all',
      block: byName('Pinwheel').id,
      color: null,
    }).doc!;
    d = run(d, ids, 'b:r1c1', { tool: 'rotate', scope: 'all', block: null, color: null }).doc!;
    d = run(d, ids, 'b:r1c1', { tool: 'flip', scope: 'this', block: null, color: null }).doc!;
    expect(q(d).layers[0].slots['b:r2c2']).toMatchObject({ rotation: 90, flip: false });
    // Mirroring a 90°-rotated block on screen = 270° + flip in placement terms.
    expect(q(d).layers[0].slots['b:r1c1']).toMatchObject({ rotation: 270, flip: true });
    d = run(d, ids, 'b:r1c1', { tool: 'erase', scope: 'this', block: null, color: null }).doc!;
    expect(q(d).layers[0].slots['b:r1c1']).toBeUndefined();
  });

  it('paints one patch in this block only, or in all identical blocks', () => {
    const { doc, ids, byName, color } = setup();
    const star = byName('Ohio Star');
    const patch = allPatches(star)[0]!.id;
    let d = run(doc, ids, 'b:r1c1', {
      tool: 'set',
      scope: 'all',
      block: star.id,
      color: null,
    }).doc!;
    const red = color('Purple');
    d = run(
      d,
      ids,
      'b:r1c1',
      { tool: 'paint', scope: 'this', block: null, color: red },
      patch,
    ).doc!;
    const fill = (slot: string) =>
      q(d).colorings[q(d).layers[0].slots[slot]!.coloring]!.fills[patch];
    expect(fill('b:r1c1')).toEqual({ color: red });
    expect(fill('b:r1c2')).not.toEqual({ color: red });
    d = run(d, ids, 'b:r1c2', { tool: 'paint', scope: 'all', block: null, color: red }, patch).doc!;
    for (const s of ['b:r1c1', 'b:r1c2', 'b:r2c1', 'b:r2c2'])
      expect(fill(s)).toEqual({ color: red });
  });

  it('paints sashes and borders as plain pieces, by kind', () => {
    const { doc, ids, color } = setup();
    const gold = color('Gold');
    let d = run(doc, ids, 'sash:v:r1c1', {
      tool: 'paint',
      scope: 'all',
      block: null,
      color: gold,
    }).doc!;
    const sashes = ids.map((x) => x.id).filter((id) => id.startsWith('sash:'));
    for (const s of sashes) {
      const c = q(d).layers[0].slots[s]!;
      expect(c.block).toBe('plain');
      expect(q(d).colorings[c.coloring]!.fills.p).toEqual({ color: gold });
    }
    expect(q(d).layers[0].slots['cs:r1c1']).toBeUndefined();
    d = run(d, ids, 'border:1:top', {
      tool: 'paint',
      scope: 'this',
      block: null,
      color: gold,
    }).doc!;
    expect(q(d).layers[0].slots['border:1:top']).toBeDefined();
    expect(q(d).layers[0].slots['border:1:left']).toBeUndefined();
    expect(d.project.blocks.filter((b) => b.id === 'plain')).toHaveLength(1);
  });

  it('swap changes a color everywhere; eyedropper and find select', () => {
    const { doc, ids, byName, color } = setup();
    const np = byName('Nine Patch');
    let d = run(doc, ids, 'b:r1c1', { tool: 'set', scope: 'all', block: np.id, color: null }).doc!;
    const patch = allPatches(np)[0]!.id;
    const before = q(d).colorings[q(d).layers[0].slots['b:r1c1']!.coloring]!.fills[patch]!;
    const teal = color('Teal');
    d = run(
      d,
      ids,
      'b:r2c2',
      { tool: 'swap', scope: 'this', block: null, color: teal },
      patch,
    ).doc!;
    const fills = Object.values(q(d).colorings).flatMap((c) => Object.values(c.fills));
    expect(fills.some((f) => JSON.stringify(f) === JSON.stringify(before))).toBe(false);
    expect(
      run(d, ids, 'b:r1c1', { tool: 'eyedropper', scope: 'this', block: null, color: null }, patch)
        .selectColor,
    ).toBe(teal);
    expect(
      run(d, ids, 'b:r1c1', { tool: 'find', scope: 'this', block: null, color: null }).selectBlock,
    ).toBe(np.id);
  });

  it('explains what is missing instead of failing', () => {
    const { doc, ids } = setup();
    expect(
      run(doc, ids, 'b:r1c1', { tool: 'set', scope: 'this', block: null, color: null }).message,
    ).toBeTruthy();
    expect(
      run(doc, ids, 'b:r1c1', { tool: 'paint', scope: 'this', block: null, color: null }).message,
    ).toBeTruthy();
  });

  it('paints an empty block space plainly (spec 026)', () => {
    const { doc, ids, color } = setup();
    const d = run(doc, ids, 'b:r1c1', {
      tool: 'paint',
      scope: 'this',
      block: null,
      color: color('Red'),
    }).doc!;
    const c = q(d).layers[0].slots['b:r1c1']!;
    expect(c.block).toBe(PLAIN_BLOCK);
    expect(Object.values(q(d).colorings[c.coloring]!.fills)).toHaveLength(1);
    expect(q(d).layers[0].slots['b:r1c2']).toBeUndefined();
  });

  it('sets and paints on a 900-block quilt in under 150 ms each', () => {
    const { doc, byName, color } = setup();
    const big = {
      ...doc,
      project: {
        ...doc.project,
        quilts: [
          {
            ...doc.project.quilts[0]!,
            layout: { ...doc.project.quilts[0]!.layout, cols: 30, rows: 30 } as never,
          },
        ],
      },
    };
    const ids = generateSlots(big.project.quilts[0]!.layout, big.project.quilts[0]!.borders).slots;
    const star = byName('Ohio Star');
    const set = () =>
      run(big, ids, 'b:r1c1', { tool: 'set', scope: 'all', block: star.id, color: null }).doc!;
    expectFast('Set on 900-block quilt', set);
    const d = set();
    expectFast('Paint alternate on 900-block quilt', () =>
      run(
        d,
        ids,
        'b:r1c1',
        { tool: 'paint', scope: 'alternate', block: null, color: color('Red') },
        allPatches(star)[0]!.id,
      ),
    );
  });

  it('a block set over another keeps its turn and flip; an empty space starts unturned', () => {
    const { doc, ids, byName } = setup();
    const set = (x: RrqDoc, slot: string, n: string) =>
      run(x, ids, slot, { tool: 'set', scope: 'this', block: byName(n).id, color: null }).doc!;
    let d = set(doc, 'b:r1c1', 'Pinwheel');
    d = run(d, ids, 'b:r1c1', { tool: 'rotate', scope: 'this', block: null, color: null }).doc!;
    d = set(d, 'b:r1c1', 'Ohio Star');
    expect(q(d).layers[0].slots['b:r1c1']).toMatchObject({ rotation: 90, flip: false });
    d = set(d, 'b:r1c2', 'Ohio Star');
    expect(q(d).layers[0].slots['b:r1c2']).toMatchObject({ rotation: 0, flip: false });
  });
  it('flip mirrors left↔right or top↕bottom as seen on screen, even on rotated blocks', () => {
    const { doc, ids, byName } = setup();
    let d = run(doc, ids, 'b:r1c1', {
      tool: 'set',
      scope: 'this',
      block: byName('Pinwheel').id,
      color: null,
    }).doc!;
    d = run(d, ids, 'b:r1c1', { tool: 'rotate', scope: 'this', block: null, color: null }).doc!; // 90°
    const z = (x: M) => x.map((v) => v + 0) as M; // -0 → 0
    const m = (x: RrqDoc): M => {
      const c = q(x).layers[0].slots['b:r1c1']!;
      return z(orient(c.rotation as 0 | 90 | 180 | 270, c.flip));
    };
    const H: M = [-1, 0, 0, 1, 1, 0]; // screen mirror left↔right in the unit square
    const V: M = [1, 0, 0, -1, 0, 1]; // screen mirror top↕bottom
    const flip = (x: RrqDoc, flipAxis: 'h' | 'v') =>
      run(x, ids, 'b:r1c1', { tool: 'flip', scope: 'this', block: null, color: null, flipAxis })
        .doc!;
    expect(m(flip(d, 'h'))).toEqual(z(mul(H, m(d))));
    expect(m(flip(d, 'v'))).toEqual(z(mul(V, m(d))));
    expect(m(flip(flip(d, 'v'), 'v'))).toEqual(m(d)); // mirroring twice restores
  });

  it('flip on an On-Point quilt mirrors across the quilt’s axes, not the turned block’s', () => {
    const { doc, byName } = setup();
    const op = produce(doc, (x) => {
      const q0 = x.project.quilts[0]!;
      q0.layout = castDraft(convertLayout(q0.layout, 'on-point', x.units));
    });
    const spaces = generateSlots(op.project.quilts[0]!.layout, op.project.quilts[0]!.borders).slots;
    const id = spaces.find((x) => x.kind === 'block')!.id;
    const t = spaces.find((x) => x.id === id)!.transform;
    let d = run(op, spaces, id, {
      tool: 'set',
      scope: 'this',
      block: byName('Pinwheel').id,
      color: null,
    }).doc!;
    const lin = (x: RrqDoc): number[] => {
      const c = q(x).layers[0].slots[id]!;
      return mul(t, orient(c.rotation as 0 | 90 | 180 | 270, c.flip))
        .slice(0, 4)
        .map((v) => Math.round(v * 1e6) / 1e6 + 0);
    };
    const flip = (x: RrqDoc, flipAxis: 'h' | 'v') =>
      run(x, spaces, id, { tool: 'flip', scope: 'this', block: null, color: null, flipAxis }).doc!;
    const before = lin(d);
    d = flip(d, 'h');
    // On screen: x changes sign, y stays.
    expect(lin(d)).toEqual([-before[0]!, before[1]!, -before[2]!, before[3]!].map((v) => v + 0));
    d = flip(flip(d, 'h'), 'v');
    expect(lin(d)).toEqual([before[0]!, -before[1]!, before[2]!, -before[3]!].map((v) => v + 0));
  });

  it('set uses the coloring chosen for that block', () => {
    const { doc, ids, byName } = setup();
    const star = byName('Ohio Star');
    const withTwo = {
      ...doc,
      project: {
        ...doc.project,
        blocks: doc.project.blocks.map((b) =>
          b.id === star.id ? { ...b, colorings: [...b.colorings, { id: 'alt', fills: {} }] } : b,
        ),
      },
    };
    const d = run(withTwo, ids, 'b:r1c1', {
      tool: 'set',
      scope: 'this',
      block: star.id,
      color: null,
      coloringOf: new Map([[star.id, 'alt']]),
    }).doc!;
    expect(q(d).colorings[q(d).layers[0].slots['b:r1c1']!.coloring]!.fills).toEqual({});
  });

  it('placements follow later changes to the block coloring, except where recolored in the quilt', () => {
    const { doc, ids, byName, color } = setup();
    const star = byName('Ohio Star');
    const [p1, p2] = allPatches(star).map((p) => p.id);
    let d = run(doc, ids, 'b:r1c1', {
      tool: 'set',
      scope: 'all',
      block: star.id,
      color: null,
    }).doc!;
    // Recolor p1 in the quilt, then clear p2 there.
    d = run(
      d,
      ids,
      'b:r1c1',
      { tool: 'paint', scope: 'all', block: null, color: color('Gold') },
      p1,
    ).doc!;
    const slotIds = Object.keys(q(d).layers[0].slots);
    const cleared = paint(q(d), slotIds, p2!, undefined, (id) =>
      d.project.blocks.find((b) => b.id === id),
    );
    d = produce(d, (x) => void (x.project.quilts[0] = cleared));
    // Now change the block's own coloring everywhere.
    d = produce(d, (x) => {
      const fills = x.project.blocks.find((b) => b.id === star.id)!.colorings[0]!.fills;
      for (const k of Object.keys(fills)) fills[k] = { color: color('Black') };
    });
    const block = d.project.blocks.find((b) => b.id === star.id)!;
    const c = q(d).colorings[q(d).layers[0].slots['b:r2c2']!.coloring];
    const fills = resolveColoring(c, block)!.fills;
    expect(fills[p1!]).toEqual({ color: color('Gold') });
    expect(fills[p2!]).toBeUndefined();
    const others = allPatches(block)
      .map((p) => p.id)
      .filter((p) => p !== p1 && p !== p2);
    expect(others.every((p) => fills[p]?.['color' as never] === color('Black'))).toBe(true);
  });
});

describe('spanning blocks (spec 057)', () => {
  it('sets a block over 2 × 2 spaces, replaces what it overlaps, keeps its size with All, splits', () => {
    const { doc: d0, byName } = setup();
    const doc = produce(d0, (d) => {
      Object.assign(d.project.quilts[0]!.layout, { cols: 3, rows: 3 });
    });
    const star = byName('Ohio Star').id;
    const nine = byName('Nine Patch').id;
    const set = (block: string, scope: ToolState['scope'] = 'this'): ToolState => ({
      tool: 'set',
      scope,
      block,
      color: null,
    });
    const span = (d: RrqDoc, at: string, k: number) => {
      const g = generateFor(q(d));
      const ix = spanIndex(g.unspanned ?? g.slots);
      return k === 1
        ? { at, k, slot: ix.byId.get(at)!, covers: [at], cells: [at] }
        : spanOf(ix, ix.byId.get(at)!, k)!;
    };
    let d = run(doc, generateFor(q(doc)).slots, 'b:r1c1', set(nine, 'all')).doc!;
    const big = setSpan(d, 'q', generateFor(q(d)), span(d, 'b:r1c1', 2), set(star));
    expect(big.replaced).toBe(4);
    d = big.doc!;
    let slots = q(d).layers[0].slots;
    expect(slots['b:r1c1']).toMatchObject({ block: star, span: 2 });
    expect(slots['b:r1c2'] ?? slots['b:r2c1'] ?? slots['b:r2c2']).toBeUndefined();
    expect(slots['b:r3c3']!.block).toBe(nine);
    expect(generateFor(q(d)).slots.find((x) => x.id === 'b:r1c1')!.size).toEqual([21, 21]);
    // Set All keeps the big block big.
    d = run(d, generateFor(q(d)).slots, 'b:r3c3', set(nine, 'all')).doc!;
    expect(q(d).layers[0].slots['b:r1c1']).toMatchObject({ block: nine, span: 2 });
    // Split: back to its first space.
    d = run(d, generateFor(q(d)).slots, 'b:r1c1', { ...set(nine), tool: 'split' }).doc!;
    expect(q(d).layers[0].slots['b:r1c1']!.span).toBeUndefined();
    // A 1U block set in a space a big block covers takes the big block out.
    d = setSpan(d, 'q', generateFor(q(d)), span(d, 'b:r1c1', 2), set(star)).doc!;
    d = setSpan(d, 'q', generateFor(q(d)), span(d, 'b:r2c2', 1), set(nine)).doc!;
    slots = q(d).layers[0].slots;
    expect(slots['b:r1c1']).toBeUndefined();
    expect(slots['b:r2c2']).toMatchObject({ block: nine });
    expect(slots['b:r2c2']!.span).toBeUndefined();
  });
});

describe('where blocks can be set', () => {
  const set = (doc: RrqDoc, ids: readonly Space[], slotId: string, block: string) =>
    run(doc, ids, slotId, { tool: 'set', scope: 'this', block, color: null });

  it('not in sashing or borders; in square cornerstones', () => {
    const { doc, ids, byName } = setup();
    const star = byName('Ohio Star').id;
    expect(set(doc, ids, 'sash:v:r1c1', star)).toEqual({
      message: 'Sashing and borders take fabric, not blocks. Use Paint.',
    });
    expect(set(doc, ids, 'border:1:top', star).doc).toBeUndefined();
    expect(q(set(doc, ids, 'cs:r1c1', star).doc!).layers[0].slots['cs:r1c1']?.block).toBe(star);
  });

  it('not in a cornerstone between sashing of different widths', () => {
    const { doc, byName } = setup();
    const layout = { ...q(doc).layout, sash: [1, 2] } as never;
    const d = { ...doc, project: { ...doc.project, quilts: [{ ...q(doc), layout }] } };
    const ids = generateSlots(layout, []).slots;
    expect(set(d, ids, 'cs:r1c1', byName('Ohio Star').id).message).toMatch(/isn't square/);
  });
});

describe('Switch coloring', () => {
  it('shows another coloring in this space, or all of that block, keeping turns', async () => {
    const { setColoring } = await import('@/editor/actions');
    const { doc, ids, byName } = setup();
    const b = byName('Ohio Star');
    let d = run(doc, ids, 'b:r1c1', { tool: 'set', scope: 'all', block: b.id, color: null }).doc!;
    d = run(d, ids, 'b:r1c1', { tool: 'rotate', scope: 'this', block: null, color: null }).doc!;
    const other = 'other-coloring';
    const one = setColoring(d, 'q', ids, 'b:r1c1', 'this', other)!;
    const base = (x: RrqDoc, id: string) =>
      q(x).colorings[q(x).layers[0].slots[id]!.coloring]!.base;
    expect(base(one, 'b:r1c1')).toBe(other);
    expect(base(one, 'b:r2c2')).not.toBe(other);
    expect(q(one).layers[0].slots['b:r1c1']!.rotation).toBe(90);
    const all = setColoring(d, 'q', ids, 'b:r1c1', 'all', other)!;
    expect(base(all, 'b:r2c2')).toBe(other);
    expect(setColoring(d, 'q', ids, 'nowhere', 'this', other)).toBeUndefined();
  });
});

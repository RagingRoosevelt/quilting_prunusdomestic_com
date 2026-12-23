import { describe, expect, it } from 'vitest';
import {
  moveBy,
  moveSpaces,
  snapStep,
  stepToward,
  turnBy,
  flipBy,
  turnSpaces,
  type Space,
} from '@/editor/move';
import type { Quilt } from '@/model/schema/quilt';

/** A 3 × 3 Straight Set grid's ids, and a quilt holding `slots`. */
const grid = new Set(
  Array.from({ length: 9 }, (_, i) => `b:r${Math.floor(i / 3) + 1}c${(i % 3) + 1}`),
);
const at = (block: string, rotation = 0, span?: number) => ({
  block,
  coloring: `c-${block}`,
  rotation: rotation as 0,
  flip: false,
  ...(span ? { span } : {}),
});
function quilt(slots: Record<string, ReturnType<typeof at>>): Quilt {
  return {
    layers: [
      { visible: true, slots, items: [] },
      { visible: true, items: [] },
      { visible: true, items: [] },
    ],
    colorings: Object.fromEntries(Object.values(slots).map((s) => [s.coloring, { fills: {} }])),
  } as unknown as Quilt;
}
const names = (q: Quilt) =>
  Object.fromEntries(Object.entries(q.layers[0].slots).map(([k, v]) => [k, v.block]));

describe('moving and turning a selection (spec 052)', () => {
  it('moves blocks, replacing what they land on and dropping what leaves the quilt', () => {
    const q = quilt({ 'b:r1c1': at('A'), 'b:r1c3': at('B'), 'b:r1c2': at('C') });
    const r = moveSpaces(q, ['b:r1c1', 'b:r1c3'], [0, 1], grid);
    // A lands on C (replaced); B goes off the right edge (dropped).
    expect(names(r.quilt)).toEqual({ 'b:r1c2': 'A' });
    expect(r.ids).toEqual(['b:r1c2']);
    expect(Object.keys(r.quilt.colorings)).toEqual(['c-A']);
  });
  it('swaps nothing it leaves: the spaces left are empty', () => {
    const q = quilt({ 'b:r1c1': at('A'), 'b:r2c1': at('B') });
    expect(names(moveSpaces(q, ['b:r1c1', 'b:r2c1'], [1, 0], grid).quilt)).toEqual({
      'b:r2c1': 'A',
      'b:r3c1': 'B',
    });
  });
  it('turns a square selection a quarter turn, each block with it', () => {
    // A at top-left, B at top-right of a 2 × 2 box: clockwise, A goes top-right, B bottom-right.
    const q = quilt({ 'b:r1c1': at('A'), 'b:r1c2': at('B', 90) });
    const ids = ['b:r1c1', 'b:r1c2', 'b:r2c1', 'b:r2c2'];
    const r = turnSpaces(q, ids, grid, true);
    expect(r.quarter).toBe(true);
    expect(r.quilt.layers[0].slots['b:r1c2']).toMatchObject({ block: 'A', rotation: 90 });
    expect(r.quilt.layers[0].slots['b:r2c2']).toMatchObject({ block: 'B', rotation: 180 });
  });
  it('turns a non-square selection (or rectangular blocks) a half turn', () => {
    const q = quilt({ 'b:r1c1': at('A'), 'b:r1c3': at('B') });
    const r = turnSpaces(q, ['b:r1c1', 'b:r1c2', 'b:r1c3'], grid, true);
    expect(r.quarter).toBe(false);
    expect(r.quilt.layers[0].slots['b:r1c3']).toMatchObject({ block: 'A', rotation: 180 });
    expect(r.quilt.layers[0].slots['b:r1c1']).toMatchObject({ block: 'B', rotation: 180 });
    expect(turnSpaces(q, ['b:r1c1', 'b:r2c2'], grid, false).quarter).toBe(false);
  });
  it('keeps a spanning block whole: it lands at its turned top-left and clears what it covers', () => {
    const q = quilt({ 'b:r1c1': at('S', 0, 2), 'b:r3c3': at('X') });
    const r = moveSpaces(q, ['b:r1c1'], [1, 1], grid);
    expect(names(r.quilt)).toEqual({ 'b:r2c2': 'S' });
    expect(names(moveSpaces(q, ['b:r1c1'], [2, 0], grid).quilt)).toEqual({ 'b:r3c3': 'X' });
  });
});

describe('moving in any layout (spaces by where they sit)', () => {
  // An On-Point-like diamond of squares turned 45°, middles on a lattice; one triangle space.
  const r = Math.SQRT1_2;
  const sq = (id: string, x: number, y: number): Space => ({
    id,
    m: [x, y],
    lin: [r, r, -r, r],
    shape: 'square',
  });
  const spaces: Space[] = [
    sq('a', 0, 0),
    sq('b', 1, 1),
    sq('c', -1, 1),
    sq('d', 0, 2),
    { id: 't', m: [2, 0], lin: [1, 0, 0, 1], shape: 'triangle' },
  ];
  it('snaps a drag to the nearest step to a space alike', () => {
    expect(snapStep(spaces, 'a', [0.9, 1.2])).toEqual([1, 1]);
    expect(snapStep(spaces, 'a', [0.1, -0.1])).toEqual([0, 0]);
    // The triangle isn't alike: no step toward it.
    expect(snapStep(spaces, 'a', [2, 0])).not.toEqual([2, 0]);
  });
  it('steps toward an arrow', () => {
    expect(stepToward(spaces, 'a', [0, 1])).toEqual([0, 2]);
    expect(stepToward(spaces, 'a', [0, -1])).toBeNull();
  });
  it('moves blocks onto spaces alike, replacing and dropping', () => {
    const q = quilt({ a: at('A'), b: at('B'), d: at('D') });
    const m = moveBy(q, ['a', 'b'], [1, 1], spaces);
    // A lands on B's space; B has no space there and is dropped; D stays.
    expect(names(m.quilt)).toEqual({ b: 'A', d: 'D' });
    expect(m.ids).toEqual(['b']);
  });
  it('turns a square selection a quarter when the spaces allow, else a half', () => {
    const q = quilt({ b: at('B'), d: at('D') });
    const t = turnBy(q, ['b', 'd'], spaces)!;
    // A quarter turn has no spaces for them: b and d swap places, each turned a half.
    expect(t.quarter).toBe(false);
    expect(names(t.quilt)).toEqual({ d: 'B', b: 'D' });
    expect(t.quilt.layers[0].slots.d!.rotation).toBe(180);
    const all = turnBy(
      quilt({ a: at('A'), b: at('B'), c: at('C'), d: at('D') }),
      ['a', 'b', 'c', 'd'],
      spaces,
    )!;
    expect(all.quarter).toBe(true);
    expect(names(all.quilt)).toEqual({ b: 'A', d: 'B', a: 'C', c: 'D' });
  });
  it('flips a selection as a group, each block mirrored', () => {
    const row: Space[] = ['l', 'm', 'r'].map((id, i) => ({
      id,
      m: [i, 0] as [number, number],
      lin: [1, 0, 0, 1] as [number, number, number, number],
      shape: 'square',
    }));
    const q = quilt({ l: at('L', 90), m: at('M') });
    const f = flipBy(q, ['l', 'm', 'r'], row, 'h', () => undefined)!;
    // Mirrored across the middle space: L goes right, M stays; each is flipped (a turn reversed).
    expect(names(f.quilt)).toEqual({ r: 'L', m: 'M' });
    expect(f.quilt.layers[0].slots.r).toMatchObject({ flip: true, rotation: 270 });
    expect(f.quilt.layers[0].slots.m).toMatchObject({ flip: true, rotation: 0 });
  });
  it('turns shaped spaces a half as a group (diamonds keep facing; triangles flip)', () => {
    // Two diamonds side by side facing the same way: they swap, each turned a half.
    const dia: Space[] = [
      { id: 'p', m: [0, 0], lin: [1, 0, 0.5, 0.87], shape: 'diamond60' },
      { id: 'q', m: [1, 0], lin: [1, 0, 0.5, 0.87], shape: 'diamond60' },
    ];
    const d = turnBy(quilt({ p: at('P'), q: at('Q') }), ['p', 'q'], dia)!;
    expect(d.quarter).toBe(false);
    expect(names(d.quilt)).toEqual({ q: 'P', p: 'Q' });
    expect(d.quilt.layers[0].slots.q!.rotation).toBe(180);
    // An up and a down triangle: the down space already faces a half turn, so no turn is added.
    const tri: Space[] = [
      { id: 'u', m: [0, 0], lin: [1, 0, 0, 1], shape: 'triangle' },
      { id: 'w', m: [1, 0], lin: [-1, 0, 0, -1], shape: 'triangle' },
    ];
    const t = turnBy(quilt({ u: at('U') }), ['u', 'w'], tri)!;
    expect(names(t.quilt)).toEqual({ w: 'U' });
    expect(t.quilt.layers[0].slots.w!.rotation).toBe(0);
  });
});

describe('a data quilt’s days follow moved blocks', () => {
  it('moves each placement with its block, dropping replaced and fallen-off ones', () => {
    const q = structuredClone(quilt({ 'b:r1c1': at('A'), 'b:r1c2': at('B'), 'b:r1c3': at('C') }));
    (q as { data?: unknown }).data = {
      on: true,
      places: [
        { space: 'b:r1c1', n: 1, block: 'A' },
        { space: 'b:r1c2', n: 2, block: 'B' },
        { space: 'b:r1c3', n: 3, block: 'C' },
      ],
    };
    // A and C move right: A lands on B (replaced), C falls off.
    const r = moveSpaces(q, ['b:r1c1', 'b:r1c3'], [0, 1], grid);
    expect(r.quilt.data!.places).toEqual([{ space: 'b:r1c2', n: 1, block: 'A' }]);
    const g = moveBy(
      q,
      ['b:r1c1'],
      [1, 0],
      [
        { id: 'b:r1c1', m: [0, 0], lin: [1, 0, 0, 1], shape: 'square' },
        { id: 'b:r1c2', m: [1, 0], lin: [1, 0, 0, 1], shape: 'square' },
      ],
    );
    expect(g.quilt.data!.places.map((p) => [p.space, p.n])).toEqual([
      ['b:r1c2', 1],
      ['b:r1c3', 3],
    ]);
  });
});

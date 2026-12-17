import { describe, expect, it } from 'vitest';
import { moveSpaces, turnSpaces } from '@/editor/move';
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

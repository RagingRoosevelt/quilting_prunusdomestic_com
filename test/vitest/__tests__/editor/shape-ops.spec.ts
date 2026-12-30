// Quilt shape edits (spec 055).
import { describe, expect, it } from 'vitest';
import {
  pickKind,
  sidesShape,
  startShape,
  switchShape,
  treeShape,
  turnShape,
} from '@/editor/shape-ops';
import { createQuilt } from '@/model/new-quilt';
import type { Layout } from '@/model/schema/quilt';

const layout: Layout = {
  style: 'straight-set',
  cols: 5,
  rows: 4,
  block: [6, 6],
  sash: [0, 0],
  sashBorder: false,
};
const q = createQuilt('Q', layout, []);

describe('shape edits', () => {
  it('starts as a circle 80% of the narrower side, on a point in the middle', () => {
    expect(startShape(q.layout, 'in')).toEqual({ kind: 'circle', size: 19, at: [15, 12] });
  });
  it('switches off and back on with the shape kept', () => {
    const on = switchShape(q, true, 'in');
    const shape = { ...on.shape!, size: 30 };
    const off = switchShape({ ...on, shape }, false, 'in');
    expect(off.shape).toEqual({ ...shape, off: true });
    expect(switchShape(off, true, 'in').shape).toEqual(shape);
  });
  it('another kind keeps the place and size; a tree skirt takes its tree size', () => {
    const s = startShape(q.layout, 'in');
    expect(pickKind(s, 'regular', 8, 'in')).toEqual({ ...s, kind: 'regular', sides: 8 });
    const skirt = pickKind(s, 'hexSkirt', 8, 'in');
    expect(skirt).toMatchObject({ size: 36, tree: 6, hole: 5, slit: 1, turned: true, at: s.at });
    expect(treeShape(skirt, 7, 'in')).toMatchObject({ size: 42, tree: 7 });
  });
  it('turns the other way up and back, and an irregular polygon starts regular again', () => {
    const s = pickKind(startShape(q.layout, 'in'), 'irregular', 5, 'in');
    expect(turnShape(s).turned).toBe(true);
    expect(turnShape(turnShape(s))).toEqual(s);
    expect(sidesShape(s, 7).corners).toHaveLength(7);
  });
});

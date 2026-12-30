// rrq v17 (spec 055): quilt shapes and the flow angle on straight sets and on-point. Shapes in
// files are untrusted: one that can't be used is left out (the quilt is a rectangle) and reported.
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { parseProject, serializeProject, stripDefaults } from '@/model/io';
import { createProject } from '@/model/new-project';
import { createQuilt } from '@/model/new-quilt';
import type { Layout, QuiltShape } from '@/model/schema/quilt';

const layout: Layout = {
  style: 'straight-set',
  cols: 4,
  rows: 4,
  block: [6, 6],
  sash: [0, 0],
  sashBorder: false,
};
const strip = stripDefaults(1) as Layout;

const withQuilt = (shape: unknown, l: Layout = layout) => {
  const q = { ...createQuilt('Topper', l, []), shape } as never;
  const doc = produce(createProject('P', 'in'), (d) => void d.project.quilts.push(q));
  return serializeProject(doc);
};
const open = async (shape: unknown, l?: Layout) => {
  const r = await parseProject(withQuilt(shape, l));
  if (!r.ok) throw new Error(r.error);
  return { shape: r.doc.project.quilts[0]!.shape, report: r.report };
};

describe('v16 → v17', () => {
  it('opens a v16 project unchanged apart from its version', async () => {
    const doc = createProject('P', 'in');
    const r = await parseProject(JSON.stringify({ ...doc, version: 16 }));
    expect(r.ok && r.doc).toEqual(doc);
  });
  it('keeps a shape and a turned straight set through a save', async () => {
    const shape: QuiltShape = { kind: 'regular', sides: 6, size: 40, turned: true, at: [3, -4] };
    const r = await parseProject(withQuilt(shape, { ...layout, flow: 30 }));
    expect(r.ok && r.doc.project.quilts[0]!.shape).toEqual(shape);
    expect(r.ok && r.doc.project.quilts[0]!.layout).toMatchObject({ flow: 30 });
    expect(r.ok && r.report).toEqual([]);
  });
});

describe('untrusted shapes', () => {
  it('leaves out one it cannot read, and says so', async () => {
    const o = await open({ kind: 'star', size: 40, at: [0, 0] });
    expect(o.shape).toBeUndefined();
    expect(o.report).toEqual([
      `Quilt "Topper": its shape couldn't be read, so it was left out (the quilt is a rectangle).`,
    ]);
  });
  it('leaves out an irregular polygon that crosses itself', async () => {
    const corners = [
      [0, 0],
      [0.4, 0.4],
      [0.4, 0],
      [0, 0.2],
    ];
    const o = await open({ kind: 'irregular', sides: 4, corners, size: 40, at: [0, 0] });
    expect(o.shape).toBeUndefined();
    expect(o.report[0]).toMatch(/crosses itself/);
  });
  it('drops settings for another kind of shape', async () => {
    const o = await open({ kind: 'circle', size: 40, hole: 5, turned: true, at: [0, 0] });
    expect(o.shape).toEqual({ kind: 'circle', size: 40, at: [0, 0] });
    expect(o.report[0]).toMatch(/settings for another shape \(hole, turned\)/);
  });
  it('a skirt whose hole is too big for it is left out', async () => {
    const o = await open({ kind: 'treeSkirt', size: 30, hole: 28, slit: 1, at: [0, 0] });
    expect(o.shape).toBeUndefined();
  });
  it('keeps a shape on a strip quilt switched off', async () => {
    const o = await open({ kind: 'circle', size: 40, at: [0, 0] }, strip);
    expect(o.shape).toEqual({ kind: 'circle', size: 40, at: [0, 0], off: true });
    expect(o.report[0]).toMatch(/switched off/);
  });
});

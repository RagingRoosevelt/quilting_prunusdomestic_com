import { describe, expect, it } from 'vitest';
import { cleanFoundation, repairFppBlock } from '@/model/fpp/format';
import { remapSections } from '@/model/blocks/remap';
import { parseProject, serializeProject } from '@/model/io';
import { createProject } from '@/model/new-project';
import { newBlock } from '@/editor/block-ops';
import { VERSION } from '@/model/schema/project';
import type { Block } from '@/model/schema/block';

const fpp = (): Block => ({ ...newBlock('F', [10, 10], 'in'), fpp: {} });

describe('FPP format (spec 056)', () => {
  it('keeps a patch in one section, numbered first, and drops unknown ids', () => {
    const r = cleanFoundation(
      {
        sections: [
          { id: 's1', patches: ['a', 'b', 'x'], painted: ['c'] },
          { id: 's2', patches: ['b'], painted: ['a', 'd'] },
          { id: 's3', patches: ['zz'] },
        ],
      },
      new Set(['a', 'b', 'c', 'd']),
    );
    expect(r.dropped).toBe(4);
    expect(r.foundation.sections).toEqual([
      { id: 's1', patches: ['a', 'b'], painted: ['c'] },
      { id: 's2', patches: [], painted: ['d'] },
    ]);
  });

  it('drops fpp from a block that isn’t drawn, and palette colors not in the project', () => {
    const grid = {
      ...fpp(),
      kind: 'grid',
      grid: { type: 'rectangle', params: {} },
    } as unknown as Block;
    const a = repairFppBlock(grid);
    expect('fpp' in a.block).toBe(false);
    expect(a.report).toHaveLength(1);
    const b = repairFppBlock({ ...fpp(), fpp: { palette: ['c1', 'gone'] } }, new Set(['c1']));
    expect(b.block.kind === 'seam' && b.block.fpp?.palette).toEqual(['c1']);
    const c = repairFppBlock(fpp());
    expect(c.report).toEqual([]);
  });

  it('remaps painted members and drops emptied sections', () => {
    const out = remapSections(
      [
        { id: 's1', patches: ['a'], painted: ['b', 'gone'] },
        { id: 's2', patches: ['gone2'] },
      ],
      [
        { id: 'a', from: 'a' },
        { id: 'b', from: 'b' },
      ],
    );
    expect(out).toEqual([{ id: 's1', patches: ['a'], painted: ['b'], needsReview: true }]);
  });

  it('round-trips an FPP block through v15 and repairs one with bad sections', async () => {
    const doc = createProject();
    const b = fpp();
    const ids = b.kind === 'seam' ? b.patches.map((p) => p.id) : [];
    const bad = {
      ...b,
      foundation: { sections: [{ id: 's', patches: [ids[0]!, 'nope'] }] },
    } as Block;
    const text = serializeProject({ ...doc, project: { ...doc.project, blocks: [bad] } });
    expect(JSON.parse(text).version).toBe(VERSION);
    const r = await parseProject(text);
    if (!r.ok) throw new Error(r.error);
    const got = r.doc.project.blocks[0]!;
    expect(got.kind === 'seam' && got.fpp).toEqual({});
    expect(got.kind === 'seam' && got.foundation?.sections[0]?.patches).toEqual([ids[0]]);
    expect(r.report.some((x) => x.includes('section'))).toBe(true);
  });

  it('moves poster printing kept under fpp (early 0.11 files) onto the block', () => {
    const poster = {
      join: 'trim' as const,
      overlap: 0.5,
      shade: false,
      trim: true,
      marks: [],
      labels: true,
      scale: false,
      offsets: { s1: [1, 2] as [number, number] },
    };
    const b = { ...fpp(), fpp: { poster } } as unknown as Block;
    const got = repairFppBlock(b).block;
    expect(got.poster).toEqual(poster);
    expect(got.kind === 'seam' && got.fpp).toEqual({});
  });

  it('opens a v14 project unchanged', async () => {
    const doc = createProject();
    const r = await parseProject(JSON.stringify({ ...doc, version: 14 }));
    expect(r.ok).toBe(true);
  });
});

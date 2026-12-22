import { describe, expect, it } from 'vitest';
import { createProject } from '@/model/new-project';
import { projectItemIds, proposedId, renameItemId } from '@/model/rename-id';
import type { RrqDoc } from '@/model/schema/project';

describe('item ids after a rename', () => {
  it('proposes <author>.<name>, kept apart from the ids taken', () => {
    const taken = new Set(['jane-doe.star', 'jane-doe.star-2']);
    expect(proposedId('jane-doe.x1', 'Jane Doe', 'Star', taken)).toBe('jane-doe.star-3');
    expect(proposedId('jane-doe.star', 'Jane Doe', 'Star', taken)).toBe('jane-doe.star');
    expect(proposedId('jane-doe.x1', 'Ann', 'Ohio Star!', taken)).toBe('ann.ohio-star');
  });

  it('follows every reference: values, keys, kinds and a rosette’s block', () => {
    const doc = structuredClone<RrqDoc>(createProject('Test'));
    const p = doc.project as unknown as Record<string, unknown>;
    p.blocks = [{ id: 'jane.abc', notecard: { name: 'A' } }, { id: 'jane.abcd' }];
    (p.palette as Record<string, unknown>).colors = [{ id: 'jane.abc' }];
    p.quilts = [
      {
        id: 'q1',
        layers: [{ slots: { s1: { block: 'jane.abc' }, s2: { block: 'jane.abc-epp' } } }],
        fills: { 'jane.abc': 'fabric:jane.abc', other: 'jane.abcd' },
      },
    ];
    const out = renameItemId(doc, 'jane.abc', 'jane.star');
    const q = (out.project as unknown as { quilts: unknown[] }).quilts[0];
    expect(q).toEqual({
      id: 'q1',
      layers: [{ slots: { s1: { block: 'jane.star' }, s2: { block: 'jane.star-epp' } } }],
      fills: { 'jane.star': 'fabric:jane.star', other: 'jane.abcd' },
    });
    expect(projectItemIds(out).has('jane.abcd')).toBe(true);
    expect(projectItemIds(out).has('jane.abc')).toBe(false);
  });
});

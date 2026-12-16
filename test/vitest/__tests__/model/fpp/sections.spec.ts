import { describe, expect, it } from 'vitest';
import {
  erase,
  forChecking,
  fromSections,
  labelsOf,
  lowestFree,
  numberPainted,
  paint,
  placeNumber,
  splitSection,
  unnumber,
  dropSection,
  inJoinOrder,
  withProposal,
} from '@/model/fpp/sections';
import { report } from '@/model/fpp/sew';
import { kaleidoscope, logCabin } from './fixtures';

describe('FPP sections and numbers (spec 056)', () => {
  it('places numbers in turn, and a patch moves when labelled again', () => {
    let f = placeNumber(undefined, 'a', 0, 1);
    f = placeNumber(f, 'b', 0, 2);
    expect(lowestFree(f, 0)).toBe(3);
    f = placeNumber(f, 'a', 1, 1);
    expect([...labelsOf(f)]).toEqual([
      ['b', { s: 0, n: 1 }],
      ['a', { s: 1, n: 1 }],
    ]);
    f = placeNumber(f, 'c', 0, 1); // takes A1 from b
    expect(f.sections[0]!.patches).toEqual(['c']);
  });
  it('keeps letters by place: a lone C stays C', () => {
    const f = placeNumber(undefined, 'a', 2, 1);
    expect(f.sections).toHaveLength(3);
    expect(labelsOf(f).get('a')).toEqual({ s: 2, n: 1 });
    expect(erase(f, 'a')!.sections).toEqual([]);
  });
  it('paints without numbers, keeps a numbered patch’s number in its own section, erases', () => {
    let f = placeNumber(undefined, 'a', 0, 1);
    expect(paint(f, 'a', 0)).toBeNull();
    f = paint(f, 'b', 0)!;
    f = paint(f, 'a', 1)!;
    expect(labelsOf(f).get('b')).toEqual({ s: 0, n: null });
    expect(labelsOf(f).get('a')).toEqual({ s: 1, n: null });
    expect(erase(f, 'zz')).toBeNull();
  });
  it('numbers painted sections in an order that sews, and checks them', () => {
    const b = kaleidoscope();
    let f = fromSections([]);
    for (const id of ['w1', 'w2', 'w3', 'w4']) f = paint(f, id, 0)!;
    for (const id of ['w5', 'w6', 'w7', 'w8']) f = paint(f, id, 1)!;
    expect(forChecking(f, b).map((c) => c.sews)).toEqual([true, true]);
    const r = numberPainted(f, b);
    expect(r.failed).toEqual([]);
    expect(
      report(
        b,
        r.foundation.sections.map((s) => s.patches),
      ).ok,
    ).toBe(true);
  });
  it('says when no order sews a painted section', () => {
    const b = logCabin();
    // Two logs that don't touch can't be one section.
    let f = paint(undefined, 'l1', 0)!;
    f = paint(f, 'l3', 0)!;
    expect(forChecking(f, b)[0]!.sews).toBe(false);
    expect(numberPainted(f, b).failed).toEqual([0]);
  });
  it('splits a section after a number, the rest a section right after it', () => {
    const f = fromSections([['a', 'b', 'c'], ['d']]);
    const g = splitSection(f, 0, 2);
    expect(g.sections.map((x) => x.patches)).toEqual([['a', 'b'], ['c'], ['d']]);
    expect(labelsOf(g).get('d')).toEqual({ s: 2, n: 1 }); // D became C
    expect(splitSection(f, 0, 3)).toBe(f); // nothing after the last number
  });
});

describe('unnumber', () => {
  it("takes one section's numbers off; it keeps its patches, painted", () => {
    const f = {
      sections: [
        { id: 'a', patches: ['p1', 'p2'], painted: ['p3'] },
        { id: 'b', patches: ['p4'] },
      ],
    };
    expect(unnumber(f, 0)).toEqual({
      sections: [
        { id: 'a', patches: [], painted: ['p1', 'p2', 'p3'] },
        { id: 'b', patches: ['p4'] },
      ],
    });
    expect(unnumber(f, 1).sections[1]).toEqual({ id: 'b', patches: [], painted: ['p4'] });
    expect(unnumber(undefined, 0)).toEqual({ sections: [] });
    // No section: every one's numbers off.
    expect(unnumber(f).sections.map((x) => x.patches.length)).toEqual([0, 0]);
  });
});
describe('one section at a time', () => {
  const f = {
    sections: [
      { id: 'a', patches: ['p1', 'p2'] },
      { id: 'b', patches: ['p3', 'p4', 'p5'] },
      { id: 'c', patches: ['p6'] },
    ],
  };
  it('drops a section, its patches left without a label', () => {
    expect(dropSection(f, 1).sections.map((x) => x.id)).toEqual(['a', 'c']);
  });
  it("puts a proposal in the picked section's place, or after the rest", () => {
    const one = withProposal(f, [['p3'], ['p4', 'p5']], 1).sections;
    expect(one.map((x) => x.patches)).toEqual([['p1', 'p2'], ['p3'], ['p4', 'p5'], ['p6']]);
    const all = withProposal(f, [['p7']]).sections;
    expect(all.map((x) => x.patches)).toEqual([['p1', 'p2'], ['p3', 'p4', 'p5'], ['p6'], ['p7']]);
  });
});

describe('inJoinOrder', () => {
  const f = {
    sections: ['a', 'b', 'c', 'd'].map((id) => ({ id, patches: [id + '1'] })),
  };
  const checked = [0, 1, 2, 3].map((s) => ({ s }));
  it('letters the sections as they join: A + D, then AD + B, then ABD + C', () => {
    const r = inJoinOrder(f, [[[0, 3], 1], 2], checked);
    expect(r?.sections.map((x) => x.id)).toEqual(['a', 'd', 'b', 'c']);
  });
  it('follows the joins as read: A + B, then E + F, then D + EF, then C + DEF', () => {
    const g = { sections: ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, patches: [id] })) };
    const six = [0, 1, 2, 3, 4, 5].map((s) => ({ s }));
    const r = inJoinOrder(
      g,
      [
        [0, 1],
        [2, [3, [4, 5]]],
      ],
      six,
    );
    expect(r?.sections.map((x) => x.id)).toEqual(['a', 'b', 'e', 'f', 'd', 'c']);
  });
  it('is null when they join in letter order already', () => {
    expect(inJoinOrder(f, [[[0, 1], 2], 3], checked)).toBeNull();
    expect(inJoinOrder(f, 0, checked)).toBeNull();
  });
});

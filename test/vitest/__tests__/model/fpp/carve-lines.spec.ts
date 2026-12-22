import { describe, expect, it } from 'vitest';
import {
  carveOnly,
  carveRegions,
  carveSet,
  mergeCarve,
  nextCarve,
  toCarve,
} from '@/model/fpp/carve-lines';
import type { Graph } from '@/model/fpp/graph';
import type { Pt } from '@/model/fpp/sew';

let n = 0;
const g = (nodes: Record<string, Pt>, lines: [string, string, string][]): Graph => ({
  nodes: new Map(Object.entries(nodes)),
  lines: lines.map(([id, a, b]) => ({ id, a, b })),
  outline: [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ],
  newId: () => `n${n++}`,
});
// A carve line across the middle (c), a detail line in the top half (d).
const base = () =>
  g({ a: [0, 5], b: [10, 5], p: [5, 0], q: [5, 5] }, [
    ['c', 'a', 'b'],
    ['d', 'p', 'q'],
  ]);

describe('carve lines', () => {
  it('counts every line as carve when none are listed', () => {
    expect([...carveSet(base(), undefined)].sort()).toEqual(['c', 'd']);
  });
  it('keeps carve lines, adds Carve-step lines and pieces of a split carve line', () => {
    const before = base();
    const after = base();
    after.nodes.set('m', [3, 5]);
    after.lines = [
      { id: 'c1', a: 'a', b: 'm' },
      { id: 'c2', a: 'm', b: 'b' },
      { id: 'd', a: 'p', b: 'q' },
      { id: 'e', a: 'q', b: 'm' },
    ];
    // A Detail-step edit: the split pieces stay carve, the new line along it too, d stays detail.
    expect(nextCarve(before, ['c'], after, false, 1e-6).sort()).toEqual(['c1', 'c2', 'e']);
    after.nodes.set('z', [2, 8]);
    after.lines.push({ id: 'f', a: 'z', b: 'm' });
    expect(nextCarve(before, ['c'], after, false, 1e-6)).not.toContain('f');
    expect(nextCarve(before, ['c'], after, true, 1e-6)).toContain('f');
  });
  it('counts a Detail line from one carve line to another as detail', () => {
    const before = g({ a: [0, 2], b: [10, 2], c: [0, 8], d: [10, 8] }, [
      ['top', 'a', 'b'],
      ['bottom', 'c', 'd'],
    ]);
    const after = g({ a: [0, 2], b: [10, 2], c: [0, 8], d: [10, 8], p: [5, 2], q: [5, 8] }, [
      ['top', 'a', 'b'],
      ['bottom', 'c', 'd'],
      ['new', 'p', 'q'],
    ]);
    expect(nextCarve(before, undefined, after, false, 1e-6).sort()).toEqual(['bottom', 'top']);
  });
  it('shows only carve lines in Carve and puts detail lines back after', () => {
    const full = base();
    const view = carveOnly(full, new Set(['c']));
    expect(view.lines.map((l) => l.id)).toEqual(['c']);
    expect(view.nodes.has('p')).toBe(false);
    view.nodes.set('b', [10, 6]);
    const back = mergeCarve(full, view, new Set(['c']));
    expect(back.lines.map((l) => l.id).sort()).toEqual(['c', 'd']);
    expect(back.nodes.get('b')).toEqual([10, 6]);
    expect(back.nodes.get('p')).toEqual([5, 0]);
  });
  it('moves a hidden detail node on a carve line with the line (FPP block 24 (3))', () => {
    const full = base(); // q (5, 5) sits on c, used only by detail line d
    const view = carveOnly(full, new Set(['c']));
    view.nodes.set('b', [10, 7]); // c tilts: its middle goes from y 5 to y 6
    const back = mergeCarve(full, view, new Set(['c']));
    expect(back.nodes.get('q')![0]).toBeCloseTo(5);
    expect(back.nodes.get('q')![1]).toBeCloseTo(6);
  });
  it('groups patches by the areas carve lines enclose', () => {
    const sq = (x: number, y: number, w: number, h: number): Pt[] => [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ];
    const block = {
      size: [10, 10] as [number, number],
      patches: [
        { id: 'tl', poly: sq(0, 0, 5, 5) },
        { id: 'tr', poly: sq(5, 0, 5, 5) },
        { id: 'bottom', poly: sq(0, 5, 10, 5) },
      ],
    };
    expect(
      carveRegions(block, [
        [
          [0, 5],
          [10, 5],
        ],
      ]),
    ).toEqual([['tl', 'tr'], ['bottom']]);
  });
  it('turns a detail line into a carve line when both ends sit on carve lines or the edge', async () => {
    const { carveBlockers } = await import('@/model/fpp/carve-lines');
    const x = base();
    expect(toCarve(x, new Set(['c']), 'd', 1e-6)).toEqual(['c', 'd']);
    // Another detail line meeting it on the carve line doesn't matter (FPP block 24).
    x.nodes.set('r', [8, 0]);
    x.lines.push({ id: 'd2', a: 'q', b: 'r' });
    expect(toCarve(x, new Set(['c']), 'd', 1e-6)).toEqual(['c', 'd']);
    // An end only on a detail line: blocked by that line.
    x.nodes.set('s', [10, 2]);
    x.nodes.set('t', [6.2, 3]);
    x.lines.push({ id: 'e', a: 's', b: 't' });
    expect(toCarve(x, new Set(['c']), 'e', 1e-6)).toBeNull();
    expect(carveBlockers(x, new Set(['c']), 'e', 1e-6)).toEqual(['d2']);
    expect(toCarve(x, new Set(['c']), 'c', 1e-6)).toBeNull();
  });
  it('turns a carve line into a detail line unless another carve line ends on it', async () => {
    const { toDetail } = await import('@/model/fpp/carve-lines');
    const x = base();
    expect(toDetail(x, new Set(['c', 'd']), 'c', 1e-6)).toBeNull(); // d ends on c
    const { detailBlockers, carveBlockers } = await import('@/model/fpp/carve-lines');
    expect(detailBlockers(x, new Set(['c', 'd']), 'c', 1e-6)).toEqual(['d']);
    expect(carveBlockers(x, new Set(['c']), 'd', 1e-6)).toEqual([]);
    expect(toDetail(x, new Set(['c', 'd']), 'd', 1e-6)).toEqual(['c']);
    expect(toDetail(x, new Set(['c']), 'd', 1e-6)).toBeNull();
  });
});

describe('contrastInks', () => {
  it('picks hues away from a green picture, dark on a light one', async () => {
    const { contrastInks } = await import('@/model/fpp/carve-lines');
    const px = 700;
    const rgb = new Float32Array(px * 3);
    for (let i = 0; i < px; i++) rgb.set([120, 200, 110], i * 3);
    const { carve, detail } = contrastInks(rgb);
    const hue = (hex: string) => {
      return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
    };
    for (const c of [carve, detail]) {
      const [r, g, b] = hue(c);
      expect(g).toBeLessThan(Math.max(r, b)); // not green
      expect((Math.max(r, g, b) + Math.min(r, g, b)) / 2).toBeLessThan(128); // dark
    }
    expect(carve).not.toBe(detail);
  });
});

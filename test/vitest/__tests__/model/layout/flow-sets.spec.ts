// Straight sets and on-point layouts turned (spec 055, owner 2026-12-29: every quilt, not only
// shaped ones): the repeat turned about the quilt's middle and trimmed to its rectangle.
import { describe, expect, it } from 'vitest';
import { flattenLoop, pathToSegs, signedArea } from '@/model/geometry/path';
import { layoutDefaults, onPointDefaults } from '@/model/io';
import { generateSlots } from '@/model/layout/slots';
import type { Layout } from '@/model/schema/quilt';

const area = (slots: { outline: Parameters<typeof pathToSegs>[0] }[]) =>
  slots.reduce(
    (s, x) => s + Math.abs(signedArea(flattenLoop(pathToSegs(x.outline, [1, 1]), 1e-4))),
    0,
  );

const straight: Layout = {
  style: 'straight-set',
  cols: 5,
  rows: 4,
  block: [6, 6],
  sash: [1, 1],
  sashBorder: false,
};

describe('turned straight sets and on-point', () => {
  for (const [name, layout] of [
    ['straight set', straight],
    ['on-point', onPointDefaults(1)],
    ['Variable Point', layoutDefaults('variable-point', 1)!],
    ['Diamond Point', layoutDefaults('diamond-point', 1)!],
  ] as [string, Layout][])
    it(`a ${name} turned 30° fills the same rectangle, trimmed`, () => {
      const flat = generateSlots(layout, []);
      const turned = generateSlots({ ...layout, flow: 30 } as Layout, []);
      expect(turned.center).toEqual(flat.center);
      expect(turned.trim).toBe(true);
      const [x0, y0, x1, y1] = turned.center;
      expect(area(turned.slots)).toBeCloseTo((x1 - x0) * (y1 - y0), 2);
      // No setting pieces when turned.
      expect(turned.slots.some((s) => s.kind === 'set')).toBe(false);
    });
  it('borders still go round the rectangle', () => {
    const g = generateSlots({ ...straight, flow: 15 }, [
      { style: 'long-horizontal', sides: [2, 2, 2, 2] },
    ] as never);
    expect(g.bounds).toEqual([-2, -2, 36, 29]);
  });
  it('a flow of 0 or 360 changes nothing', () => {
    const flat = generateSlots(straight, []);
    expect(generateSlots({ ...straight, flow: 360 }, []).slots).toEqual(flat.slots);
    expect(generateSlots({ ...straight, flow: 0 }, []).slots).toEqual(flat.slots);
  });
});

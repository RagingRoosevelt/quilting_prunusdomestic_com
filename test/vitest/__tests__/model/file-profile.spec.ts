import { describe, expect, it } from 'vitest';
import { prettyJson } from '@/model/json';
import { profileText, shown, squarify, type SizeNode } from '@/model/file-profile';

describe('file size profiler', () => {
  const text = prettyJson({
    format: 'rrq',
    project: { quilts: [{ notecard: { name: 'Big' }, x: 'a'.repeat(900) }, { id: 'q2' }] },
  });

  it('sizes parts so the whole matches the file, and names array items', () => {
    const root = profileText(text)!;
    expect(root.bytes).toBeCloseTo(new TextEncoder().encode(text).length, 6);
    // Parts add up to the file: less "{\n" and "}", plus a comma the last part doesn't have.
    expect(root.children!.reduce((t, c) => t + c.bytes, 0)).toBe(root.bytes - 2);
    const quilts = root.children![1]!.children![0]!;
    expect(quilts.children!.map((c) => c.label)).toEqual(['Big', 'q2']);
    expect(quilts.children![0]!.bytes).toBeGreaterThan(900);
    expect(profileText('not json')).toBeNull();
  });

  it("measures a part the same whatever else the file holds (a removed picture doesn't change it)", () => {
    const block = {
      patches: [
        {
          id: 'p1',
          points: [
            [0, 0],
            [1, 0],
            [0, 1],
          ],
        },
      ],
    };
    const size = (extra: object) =>
      profileText(prettyJson({ project: { block, ...extra } }))!.children![0]!.children![0]!.bytes;
    expect(size({ picture: 'x'.repeat(50000) })).toBe(size({}));
  });

  it('lays tiles that fill the box exactly, by size', () => {
    const n = (bytes: number): SizeNode => ({ label: String(bytes), bytes });
    const tiles = squarify([n(50), n(30), n(15), n(5)], 0, 0, 200, 100);
    const area = tiles.reduce((s, t) => s + t.w * t.h, 0);
    expect(area).toBeCloseTo(20000, 6);
    expect(tiles[0]!.w * tiles[0]!.h).toBeCloseTo(10000, 6);
    for (const t of tiles) expect(t.x + t.w).toBeLessThanOrEqual(200 + 1e-9);
  });

  it('puts tiny parts together as "N more"', () => {
    const root: SizeNode = {
      label: 'r',
      bytes: 1000,
      children: [
        { label: 'a', bytes: 990 },
        { label: 'b', bytes: 1 },
        { label: 'c', bytes: 1 },
      ],
    };
    expect(shown(root).map((c) => c.label)).toEqual(['a', '2 more']);
  });
});

import { describe, expect, it } from 'vitest';
import { profileText, shown, squarify, type SizeNode } from '@/model/file-profile';

describe('file size profiler', () => {
  const text = JSON.stringify(
    {
      format: 'rrq',
      project: { quilts: [{ notecard: { name: 'Big' }, x: 'a'.repeat(900) }, { id: 'q2' }] },
    },
    null,
    2,
  );

  it('sizes parts so the whole matches the file, and names array items', () => {
    const root = profileText(text)!;
    expect(root.bytes).toBeCloseTo(new TextEncoder().encode(text).length, 6);
    const quilts = root.children![1]!.children![0]!;
    expect(quilts.children!.map((c) => c.label)).toEqual(['Big', 'q2']);
    expect(quilts.children![0]!.bytes).toBeGreaterThan(900);
    expect(profileText('not json')).toBeNull();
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

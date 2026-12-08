// Rust core (rrq-core/, WebAssembly) against the TypeScript it replaces: same results bit for bit,
// and how long each takes. The setup file loads the core for every test.
import { afterEach, describe, expect, it } from 'vitest';
import { core, loadCoreSync, unloadCore } from '@/model/core';
import { onPointDefaults } from '@/model/io';
import {
  clipConvex,
  clipConvexTs,
  clipPolygon,
  clipPolygonTs,
  relation,
  relationTs,
} from '@/model/layout/clip';
import { generateSlots } from '@/model/layout/slots';
import type { Pt } from '@/model/geometry/path';
import type { Bounds } from '@/model/layout/slots';
import type { Layout } from '@/model/schema/quilt';
import { readFileSync } from 'node:fs';

const WASM = readFileSync('src/wasm/rrq_core_bg.wasm');
afterEach(() => loadCoreSync(WASM));

// mulberry32: the same cases every run.
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const R: Bounds = [0, 0, 10, 8];
const rand = rng(57);
const randomPoly = (): Pt[] => {
  const n = 3 + Math.floor(rand() * 8);
  // Snapped to halves now and then, so points land exactly on the rectangle's sides.
  const v = () => (rand() < 0.3 ? Math.round(rand() * 28 - 7) / 2 : rand() * 14 - 2);
  return Array.from({ length: n }, (): Pt => [v(), v()]);
};
const convex = (n: number, cx: number, cy: number, r: number): Pt[] =>
  Array.from({ length: n }, (_, i): Pt => [
    cx + r * Math.cos((2 * Math.PI * i) / n),
    cy + r * Math.sin((2 * Math.PI * i) / n),
  ]);
const edgeCases: Pt[][] = [
  [],
  [[1, 1]],
  [
    [0, 0],
    [10, 0],
    [10, 8],
    [0, 8],
  ], // exactly the rectangle
  [
    [0, 0],
    [5, 0],
    [10, 0],
  ], // collinear on a side
  [
    [-1, -1],
    [-1, -1],
    [11, 9],
  ], // repeated point
  [
    [20, 20],
    [21, 20],
    [21, 21],
  ], // outside
];
const polys = [...edgeCases, ...Array.from({ length: 2000 }, randomPoly)];

// Object.is: -0 ≠ 0 and NaN = NaN, so this is bit for bit.
const same = (a: unknown, b: unknown) =>
  expect(JSON.stringify(bits(a))).toBe(JSON.stringify(bits(b)));
const bits = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(bits)
    : typeof v === 'number'
      ? Object.is(v, -0)
        ? '-0'
        : String(v)
      : v;

describe('Rust core matches the TypeScript', () => {
  it('is loaded in tests', () => expect(core()).not.toBeNull());

  it('relation and clipPolygon, 2006 polygons', () => {
    for (const p of polys) {
      expect(relation(p, R)).toBe(relationTs(p, R));
      same(clipPolygon(p, R), clipPolygonTs(p, R));
    }
  });

  it('clipConvex, including a window whose midpoint lies on the line (sign 0)', () => {
    const windows = [convex(3, 5, 4, 4), convex(6, 3, 3, 5), convex(8, 5, 4, 2)];
    for (const w of windows)
      for (const p of polys.slice(0, 500)) same(clipConvex(p, w), clipConvexTs(p, w));
    const flatWindow: Pt[] = [
      [0, 0],
      [2, 0],
      [4, 0],
    ];
    same(clipConvex(polys[2]!, flatWindow), clipConvexTs(polys[2]!, flatWindow));
  });

  it('whole layouts: a 40 × 40 on-point quilt has the same slots either way', () => {
    const layout: Layout = {
      ...onPointDefaults(1),
      cols: 40,
      rows: 40,
      block: 10,
      sash: 1,
      edge: { finish: 'exact', float: 0 },
    };
    const rust = generateSlots(layout, []);
    unloadCore();
    const ts = generateSlots(layout, []);
    same(rust.slots, ts.slots);
  });
});

describe('Timing (printed, not asserted)', () => {
  const time = (fn: () => void, n: number) => {
    fn(); // warm up
    const t = performance.now();
    for (let i = 0; i < n; i++) fn();
    return (performance.now() - t) / n;
  };

  it('micro and whole-layout timings', () => {
    const big = convex(64, 5, 4, 6);
    const cases = {
      'clipPolygon, 4 points': () => clipPolygon(polys[10]!, R),
      'clipPolygon, 64 points': () => clipPolygon(big, R),
      'relation, 64 points': () => relation(big, R),
    };
    const layout: Layout = {
      ...onPointDefaults(1),
      cols: 40,
      rows: 40,
      block: 10,
      sash: 1,
      edge: { finish: 'exact', float: 0 },
    };
    const rows: string[] = [];
    for (const [name, fn] of Object.entries(cases)) {
      loadCoreSync(WASM);
      const rust = time(fn, 20000);
      unloadCore();
      const ts = time(fn, 20000);
      rows.push(`${name}: Rust ${(rust * 1e3).toFixed(2)} µs, TS ${(ts * 1e3).toFixed(2)} µs`);
    }
    loadCoreSync(WASM);
    const rust = time(() => generateSlots(layout, []), 10);
    unloadCore();
    const ts = time(() => generateSlots(layout, []), 10);
    rows.push(`generateSlots 40 × 40 on-point: Rust ${rust.toFixed(1)} ms, TS ${ts.toFixed(1)} ms`);
    console.log(`\n${rows.join('\n')}`);
  });
});

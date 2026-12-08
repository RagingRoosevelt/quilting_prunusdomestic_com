import { describe, expect, it } from 'vitest';
import type { Pt } from '@/model/fpp/sew';
import { inPoly } from '@/model/fpp/geom';
import { colorAt, edgeNear, houghSegments, workImage, type Mapping } from '@/model/fpp/picture';
import { carveSuggestions } from '@/model/fpp/carve';
import { edgeLines, fitToEdge, outlineArea, stopAlongside } from '@/model/fpp/detail';
import { sides } from '@/model/fpp/geom';

// 200 px picture over a 10 in block: a red triangle with a blue rectangle in it, on cream.
const S = 200;
const tri: Pt[] = [
  [25, 175],
  [100, 30],
  [175, 175],
];
const rect: Pt[] = [
  [82, 120],
  [118, 120],
  [118, 175],
  [82, 175],
];
function picture(keep?: Uint8Array) {
  const data = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const q: Pt = [x + 0.5, y + 0.5];
      const c = inPoly(rect, q) ? [40, 70, 140] : inPoly(tri, q) ? [190, 40, 45] : [240, 230, 210];
      data.set([...c, 255], (y * S + x) * 4);
    }
  return workImage({ width: S, height: S, data }, undefined, keep);
}
const m: Mapping = { frame: { x: 0, y: 0, w: 10, h: 10 }, W: S, H: S };
const outline: Pt[] = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];
const w = picture();

describe('FPP picture helpers (spec 056)', () => {
  it('finds edges near a point and the straight edges in the picture', () => {
    expect(Math.abs(edgeNear(w, [84, 150], 6)![0] - 82)).toBeLessThan(1);
    expect(edgeNear(w, [50, 50], 4)).toBeNull();
    const lines = edgeLines(houghSegments(w), sides(outline), outline, m, [10, 10]);
    // The rectangle's two sides and top, the triangle's sides and base: one line each.
    const vertical = lines.filter((l) => Math.abs(l.dir[0]) < 0.1);
    expect(vertical.map((l) => Math.round(l.mid[0] * 20)).sort((a, b) => a - b)).toEqual([82, 118]);
  });
  it('stops a suggested line where it meets a drawn line at a shallow angle (TC-406)', () => {
    // A level line at y = 4; the suggestion climbs 1 in 10 from (8, 3) and crosses it at x = -2.
    const drawn: [Pt, Pt][] = [
      [
        [-10, 4],
        [10, 4],
      ],
    ];
    // Shallow: within reach of the line from about x = 0 on, so it ends on the line there.
    const end = stopAlongside(drawn, [8, 3], [-2, 4], 0.2)!;
    expect(end[0]).toBeGreaterThan(-0.5);
    expect(end[1]).toBe(4);
    // Steep: straight up to the line, its exact crossing.
    expect(stopAlongside(drawn, [8, 3], [8, 4], 0.2)).toEqual([8, 4]);
    // Starting on a line: no suggestion.
    expect(stopAlongside(drawn, [5, 4], [5, 9], 0.2)).toBeNull();
  });
  it('carves the triangle’s sides off first', () => {
    const r = carveSuggestions([{ key: 'all', poly: outline }], sides(outline), w, m, [10, 10], {
      tol: 40,
      purity: 90,
    });
    expect(r.list.length).toBeGreaterThan(1);
    const slopes = r.list.slice(0, 2).map((c) => {
      const [a, b] = c.seg;
      return Math.abs((b[1] - a[1]) / (b[0] - a[0]));
    });
    // The triangle's sides rise 145 px over 75 px.
    for (const s of slopes) expect(s).toBeCloseTo(145 / 75, 0);
  });
  it('fits a rough line onto the rectangle’s side', () => {
    const [a, b] = fitToEdge(
      w,
      m,
      [4.35, 6.3],
      [4.0, 8.5],
      0.13,
      sides(outline),
      [false, false],
      0.5,
    );
    // Within 2 px of the side at this picture's 20 px per inch.
    expect(Math.abs(a[0] - 4.1)).toBeLessThan(0.1);
    expect(Math.abs(b[0] - 4.1)).toBeLessThan(0.1);
  });
  it('outlines the rectangle as four corners', () => {
    const r = outlineArea(w, m, [5, 7.5], 40, 0.05, outline);
    if (!('poly' in r)) throw new Error(r.why);
    expect(r.poly).toHaveLength(4);
  });
  it('leaves out what a mask hides: no colors, edges or areas there', () => {
    // Hide the triangle's left half (x < 100).
    const keep = new Uint8Array(S * S);
    for (let i = 0; i < keep.length; i++) keep[i] = i % S >= 100 ? 1 : 0;
    const hw = picture(keep);
    expect(colorAt(hw, [50, 150])).toBeNull();
    expect(colorAt(hw, [150, 190])).not.toBeNull();
    // The left side of the rectangle (x 82) is hidden; the right one (x 118) still shows.
    expect(edgeNear(hw, [84, 150], 6)).toBeNull();
    expect(Math.abs(edgeNear(hw, [116, 150], 6)![0] - 118)).toBeLessThan(1);
    // The mask's own border (x 100) is no edge.
    expect(edgeNear(hw, [100, 100], 3)).toBeNull();
    expect('why' in outlineArea(hw, m, [2.5, 9], 40, 0.1, outline)).toBe(true);
  });
  it('carves round what a mask leaves showing', () => {
    // Only the triangle shows: the biggest cut runs along one of its sides.
    const keep = new Uint8Array(S * S);
    for (let i = 0; i < keep.length; i++)
      keep[i] = inPoly(tri, [(i % S) + 0.5, Math.floor(i / S) + 0.5]) ? 1 : 0;
    const r = carveSuggestions(
      [{ key: 'all', poly: outline }],
      sides(outline),
      picture(keep),
      m,
      [10, 10],
      {
        tol: 40,
        purity: 90,
      },
    );
    expect(r.list.length).toBeGreaterThan(0);
    // It rests against the triangle: along a side (within 2 px) or the base (y 175).
    const near = (p: Pt) => {
      const q: Pt = [p[0] * 20, p[1] * 20];
      return [0, 1, 2].some((k) => {
        const a = tri[k]!,
          b = tri[(k + 1) % 3]!;
        const t = Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1]));
        return t / Math.hypot(b[0] - a[0], b[1] - a[1]) < 2;
      });
    };
    const [a, b] = r.list[0]!.seg;
    const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    expect(near(mid) || Math.abs(mid[1] * 20 - 175) < 2, `${String(a)} to ${String(b)}`).toBe(true);
  });
});

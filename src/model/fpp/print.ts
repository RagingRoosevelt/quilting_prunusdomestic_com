// FPP section templates (spec 056): a section prints as one foundation, its patches together with
// the seams between them and no seam allowance inside; the seam allowance goes round the outside.
import type { SeamBlock } from '../schema/block';
import type { ColoringBody } from '../schema/coloring';
import { flattenLoop, pathToSegs, type Pt } from '../geometry/path';
import { fillKey } from '../coloring';
import { area, ccw, simplify } from '../print/polygon';
import { LETTERS } from './sew';

export interface SectionPiece {
  /** The section's id (a patch in no section: the patch's), for keeping its print settings. */
  id: string;
  /** The section's letter ("?" for a patch in no section). */
  letter: string;
  /** Finished outline of the whole section, project units, counter-clockwise. */
  poly: Pt[];
  /** Seams between its patches. */
  inner: [Pt, Pt][];
  /** Its patches: sewing label (A1; A for painted, unnumbered), outline and fill key. */
  parts: { label: string; poly: Pt[]; fill: string }[];
}

/**
 * Each section of an FPP block at `size` as one template, in letter order; patches in no section
 * after, one each. Colored by `coloring`.
 */
export function sectionPieces(
  block: SeamBlock,
  size: [number, number],
  coloring?: ColoringBody,
): SectionPiece[] {
  const tol = 1e-3 * Math.max(...size);
  const polys = new Map(
    block.patches.map((p) => [p.id, ccw(flattenLoop(pathToSegs(p.path, size), tol))]),
  );
  const fill = (id: string) => fillKey(coloring?.fills[id]);
  const used = new Set<string>();
  const groups: { id: string; letter: string; parts: { id: string; label: string }[] }[] = (
    block.foundation?.sections ?? []
  ).map((s, i) => {
    const L = LETTERS[i] ?? '?';
    const parts = [
      ...s.patches.map((id, k) => ({ id, label: `${L}${k + 1}` })),
      ...(s.painted ?? []).map((id) => ({ id, label: L })),
    ].filter((x) => polys.has(x.id));
    parts.forEach((x) => used.add(x.id));
    return { id: s.id, letter: L, parts };
  });
  for (const p of block.patches)
    if (!used.has(p.id)) groups.push({ id: p.id, letter: '?', parts: [{ id: p.id, label: '?' }] });
  return groups
    .filter((g) => g.parts.length)
    .map((g) => {
      const parts = g.parts.map((x) => ({
        label: x.label,
        poly: polys.get(x.id)!,
        fill: fill(x.id),
      }));
      const { outline, inner } = merge(
        parts.map((x) => x.poly),
        tol * 1e-2,
      );
      return { id: g.id, letter: g.letter, poly: outline, inner, parts };
    });
}

/**
 * The outline round touching polygons, and the edges between them. Edges two polygons share run
 * opposite ways (both counter-clockwise), so they cancel: what is left is the outline. A vertex
 * sitting along a neighbour's edge splits that edge first, so shared edges match end to end.
 * Several separate pieces: the largest outline.
 */
export function merge(polys: Pt[][], tol: number): { outline: Pt[]; inner: [Pt, Pt][] } {
  const all = polys.flat();
  const split = polys.map((poly) =>
    poly.flatMap((a, i) => {
      const b = poly[(i + 1) % poly.length]!;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const L2 = dx * dx + dy * dy;
      if (L2 < tol * tol) return [a];
      const on = all
        .map((p) => ({ p, t: ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 }))
        .filter(
          ({ p, t }) =>
            t > 1e-9 &&
            t < 1 - 1e-9 &&
            Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / Math.sqrt(L2) < tol,
        )
        .sort((x, y) => x.t - y.t)
        .map((x) => x.p);
      return [a, ...on];
    }),
  );
  const key = (p: Pt) => `${Math.round(p[0] / tol)},${Math.round(p[1] / tol)}`;
  const edges = new Map<string, [Pt, Pt]>();
  const inner: [Pt, Pt][] = [];
  for (const poly of split)
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length]!;
      const [ka, kb] = [key(a), key(b)];
      if (ka === kb) return;
      const back = `${kb}|${ka}`;
      if (edges.has(back)) {
        inner.push([a, b]);
        edges.delete(back);
      } else edges.set(`${ka}|${kb}`, [a, b]);
    });
  // Chain what is left into loops.
  const from = new Map<string, [Pt, Pt][]>();
  for (const e of edges.values()) {
    const k = key(e[0]);
    from.set(k, [...(from.get(k) ?? []), e]);
  }
  const loops: Pt[][] = [];
  for (;;) {
    const start = [...from.values()].find((l) => l.length);
    if (!start) break;
    const loop: Pt[] = [];
    let e: [Pt, Pt] | undefined = start.pop();
    while (e && loop.length < 10000) {
      loop.push(e[0]);
      e = from.get(key(e[1]))?.pop();
    }
    loops.push(loop);
  }
  const outline = loops.sort((a, b) => area(b) - area(a))[0] ?? [];
  return { outline: simplify(outline, tol), inner };
}

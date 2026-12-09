// Detail helpers (spec 056, prototype I): straight picture edges offered as lines, a drawn line fitted
// to the picture edge it follows, and a color area's outline. Block units; the picture through its
// `Mapping`.
import type { Pt } from './sew';
import { cross, dist, inPoly, lerp, nearestOn, rayHit, sub, unit, type Seg } from './geom';
import {
  contour,
  fitLine,
  flood,
  fromImg,
  houghSegments,
  simplify,
  toImg,
  unitsPerPx,
  type EdgeSeg,
  type Mapping,
  type Work,
} from './picture';

/** A line from a-b's middle, both ways to the first line it meets (so it ends in T-junctions). */
export function extendBoth(drawn: Seg[], a: Pt, b: Pt): Seg | null {
  const mid = lerp(a, b, 0.5);
  const p = rayHit(mid, b, drawn),
    q = rayHit(mid, a, drawn);
  return p && q ? [p, q] : null;
}

/**
 * A line from `mid` to `end` stopped where it first runs within `tol` of a drawn line (meeting one
 * at a shallow angle, it would otherwise run on along it): it ends on that line there. A steep
 * crossing keeps its exact end. Null when `mid` itself is on a line.
 */
export function stopAlongside(drawn: Seg[], mid: Pt, end: Pt, tol: number): Pt | null {
  if (nearestOn(drawn, mid, tol)) return null;
  const L = dist(mid, end);
  const n = Math.ceil(L / (tol / 2));
  for (let k = 1; k < n; k++) {
    const p = lerp(mid, end, k / n);
    const q = nearestOn(drawn, p, tol);
    // Within 2 tol of the end: the line it ends on, crossed steeply enough.
    if (q) return dist(p, end) < 2 * tol ? end : q;
  }
  return end;
}

export interface EdgeLine {
  seg: Seg;
  /** The picture edge's length (image px). */
  len: number;
  dir: Pt;
  mid: Pt;
}
/**
 * Up to `max` straight picture edges as lines, longest first, run on to the lines they meet. Ones
 * along a line already drawn, outside the block, or the same edge found again are left out.
 */
export function edgeLines(
  edges: EdgeSeg[],
  drawn: Seg[],
  outline: Pt[],
  m: Mapping,
  size: [number, number],
  max = 8,
): EdgeLine[] {
  const tol = Math.max(...size) / 60;
  const list: EdgeLine[] = [];
  for (const hs of edges) {
    if (list.length >= max) break;
    const a = fromImg(m, hs.a),
      b = fromImg(m, hs.b);
    const mid = lerp(a, b, 0.5);
    if (!inPoly(outline, mid)) continue;
    if ([a, mid, b].every((q) => nearestOn(drawn, q, tol))) continue;
    const run = extendBoth(drawn, a, b);
    if (!run) continue;
    const ends = run.map((e) => stopAlongside(drawn, mid, e, tol));
    if (!ends[0] || !ends[1]) continue;
    const seg: Seg = [ends[0], ends[1]];
    if ([0.25, 0.5, 0.75].every((t) => nearestOn(drawn, lerp(seg[0], seg[1], t), tol))) continue;
    const dir = unit(sub(b, a))!;
    // The same picture edge found again a degree or two off: same direction, same place.
    if (
      list.some(
        (o) =>
          Math.abs(cross(o.dir, dir)) < Math.sin((8 * Math.PI) / 180) &&
          Math.abs(cross(o.dir, sub(mid, o.mid))) < tol * 3,
      )
    )
      continue;
    list.push({ seg, len: hs.len, dir, mid });
  }
  return list;
}
export { houghSegments };

/**
 * A drawn line moved onto the picture edge within `band` (block units). Ends that started or ended
 * on something (`attached`) stay on the lines the fitted line reaches, when those are close.
 */
export function fitToEdge(
  w: Work,
  m: Mapping,
  a: Pt,
  b: Pt,
  band: number,
  drawn: Seg[],
  attached: [boolean, boolean],
  near: number,
): Seg {
  const [fa, fb] = fitLine(w, toImg(m, a), toImg(m, b), band / unitsPerPx(m)).map((q) =>
    fromImg(m, q),
  ) as [Pt, Pt];
  const ext = extendBoth(drawn, fa, fb);
  const pick = (orig: Pt, fitEnd: Pt, was: boolean): Pt => {
    if (!was || !ext) return fitEnd;
    const e = dist(ext[0], fitEnd) < dist(ext[1], fitEnd) ? ext[0] : ext[1];
    return dist(e, orig) < near ? e : fitEnd;
  };
  return [pick(a, fa, attached[0]), pick(b, fb, attached[1])];
}

/**
 * The color area under `p` as a polygon (block units), simplified to within `simp` block units, or
 * a reason it couldn't be made.
 */
export function outlineArea(
  w: Work,
  m: Mapping,
  p: Pt,
  tol: number,
  simp: number,
  outline: Pt[],
): { poly: Pt[] } | { why: string } {
  const [ix, iy] = toImg(m, p).map(Math.floor) as [number, number];
  if (ix < 0 || iy < 0 || ix >= w.W || iy >= w.H) return { why: 'Tap on the picture.' };
  if (w.keep && !w.keep[iy * w.W + ix]) return { why: 'Tap on a part of the picture that shows.' };
  const { mask, n } = flood(w, ix, iy, tol);
  if (n < 12) return { why: 'That area is too small at this color range.' };
  const inBlock = (q: Pt): Pt =>
    inPoly(outline, q)
      ? q
      : (nearestOn(
          outline.map((c, i): Seg => [c, outline[(i + 1) % outline.length]!]),
          q,
          Infinity,
        ) ?? q);
  const poly = simplify(
    contour(w, mask).map((q) => inBlock(fromImg(m, q))),
    simp,
  );
  return poly.length < 3 ? { why: 'That outline came out too small to keep.' } : { poly };
}

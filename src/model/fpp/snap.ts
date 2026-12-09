// FPP snapping (spec 056, prototype I): nodes (with crossings) first, then grid points, then two
// guides meeting, then the nearest single guide or picture edge. Guides: lines, lines' extensions,
// level or plumb with the nearest node each way, and angles in steps from the line's other ends.
// Gravity is in screen pixels: `px` turns pixels into block units at the current zoom.
import type { FppPrefs, SnapKind } from './prefs';
import type { Pt } from './sew';
import { crossings, dist, dot, nearestOn, sides, sub, unit, cross, type Seg } from './geom';
import { attached, segOf, type Graph } from './graph';

export interface Guide {
  kind: string;
  k: SnapKind;
  a: Pt;
  d: Pt;
  seg?: Seg;
  /** Gravity in block units (angles: Infinity). */
  g: number;
  /** For angles: how far off the step, as a share of the gravity. */
  ang?: number;
}
export interface Snapped {
  p: Pt;
  /** What it snapped to ("node", "grid", "line", "level with a node + 45°", …), or null. */
  kind: string | null;
  guides: Guide[];
}
export interface SnapOptions {
  /** The other ends of the line being drawn or the lines of the node being moved. */
  froms?: Pt[] | undefined;
  /** Nodes (and their lines) to leave out: the node being moved and its riders. */
  skip?: Set<string> | undefined;
  /** A shaped block's triangle grid: its nearest point, in place of the square grid. */
  lattice?: { nearest(p: Pt): Pt } | undefined;
  /** The strongest picture edge within r of p, if any. */
  edge?: ((p: Pt, r: number) => Pt | null) | undefined;
}

/** Grid points: from the outline's top-left corner, every `gridIn` (Step) or the outline's box cut
 *  into `divisions` (Divisions), as the block editor's grid. */
export function gridOf(
  outline: readonly Pt[],
  sn: Pick<FppPrefs['snap'], 'gridMode' | 'gridIn' | 'divisions'>,
): { o: Pt; s: Pt; size: Pt } {
  const xs = outline.map((q) => q[0]),
    ys = outline.map((q) => q[1]);
  const o: Pt = [Math.min(...xs), Math.min(...ys)];
  const size: Pt = [Math.max(...xs) - o[0], Math.max(...ys) - o[1]];
  const s: Pt =
    sn.gridMode === 'step'
      ? [sn.gridIn, sn.gridIn]
      : [size[0] / sn.divisions[0], size[1] / sn.divisions[1]];
  return { o, s, size };
}

const project = (c: Guide, p: Pt): Pt => {
  if (c.seg) return nearestOn([c.seg], p, Infinity) ?? c.seg[0];
  const t = dot(sub(p, c.a), c.d);
  return [c.a[0] + c.d[0] * t, c.a[1] + c.d[1] * t];
};
const away = (c: Guide, q: Pt) =>
  c.seg ? dist(q, project(c, q)) : Math.abs(cross(sub(q, c.a), c.d));

export function snapAt(
  g: Graph,
  p: Pt,
  sn: FppPrefs['snap'],
  px: (n: number) => number,
  o: SnapOptions = {},
): Snapped {
  const skip = o.skip ?? new Set<string>();
  const skipL = new Set([...skip].flatMap((n) => attached(g, n).map((l) => l.id)));
  const segs: Seg[] = [
    ...sides(g.outline),
    ...g.lines.filter((l) => !skipL.has(l.id)).map((l) => segOf(g, l)),
  ];
  const nodePts: Pt[] = [
    ...g.outline,
    ...[...g.nodes].filter(([id]) => !skip.has(id)).map(([, q]) => q),
  ];
  if (sn.nodes.on) {
    let best: Pt | null = null,
      bd = px(sn.nodes.g);
    for (const q of [...nodePts, ...crossings(segs)]) {
      const d = dist(q, p);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    if (best) return { p: best, kind: 'node', guides: [] };
  }
  if (sn.grid.on) {
    const {
      o: [ox, oy],
      s: [sx, sy],
    } = gridOf(g.outline, sn);
    const q: Pt = o.lattice
      ? o.lattice.nearest(p)
      : [ox + Math.round((p[0] - ox) / sx) * sx, oy + Math.round((p[1] - oy) / sy) * sy];
    if (dist(q, p) < px(sn.grid.g)) return { p: q, kind: 'grid', guides: [] };
  }
  const C: Guide[] = [];
  for (const s of segs) {
    const d = unit(sub(s[1], s[0]));
    if (!d) continue;
    if (sn.lines.on) C.push({ kind: 'line', k: 'lines', a: s[0], d, seg: s, g: px(sn.lines.g) });
    if (sn.align.on)
      C.push({ kind: 'in line with a line', k: 'align', a: s[0], d, g: px(sn.align.g) });
  }
  if (sn.hv.on) {
    // Only the nearest node to the side (level) and the nearest above or below (plumb).
    const gr = px(sn.hv.g);
    let lv: Pt | null = null,
      pl: Pt | null = null;
    for (const q of nodePts) {
      if (Math.abs(q[1] - p[1]) < gr && (!lv || Math.abs(q[0] - p[0]) < Math.abs(lv[0] - p[0])))
        lv = q;
      if (Math.abs(q[0] - p[0]) < gr && (!pl || Math.abs(q[1] - p[1]) < Math.abs(pl[1] - p[1])))
        pl = q;
    }
    if (lv) C.push({ kind: 'level with a node', k: 'hv', a: lv, d: [1, 0], g: gr });
    if (pl) C.push({ kind: 'plumb with a node', k: 'hv', a: pl, d: [0, 1], g: gr });
  }
  if (sn.angle.on)
    for (const f of o.froms ?? []) {
      const v = sub(p, f);
      if (Math.hypot(v[0], v[1]) < 1e-9) continue;
      const a = Math.atan2(v[1], v[0]),
        stp = (sn.step * Math.PI) / 180,
        a2 = Math.round(a / stp) * stp;
      const diff = (Math.abs(a - a2) * 180) / Math.PI;
      let deg = Math.round((-a2 * 180) / Math.PI) % 180;
      if (deg < 0) deg += 180;
      if (diff <= sn.angle.g)
        C.push({
          kind: `${deg}°`,
          k: 'angle',
          a: f,
          d: [Math.cos(a2), Math.sin(a2)],
          g: Infinity,
          ang: diff / sn.angle.g,
        });
    }
  const hits = C.map((c) => ({ c, d: away(c, p) }))
    .filter((h) => h.c.k === 'angle' || h.d <= h.c.g)
    .map((h) => ({ ...h, n: h.c.k === 'angle' ? h.c.ang! : h.d / h.c.g }))
    .sort((a, b) => a.n - b.n);
  const top = hits.slice(0, 14);
  // Two guides meeting near p.
  let pair: Snapped | null = null,
    pd = Infinity;
  for (let i = 0; i < top.length; i++)
    for (let j = i + 1; j < top.length; j++) {
      const a = top[i]!.c,
        b = top[j]!.c;
      const den = cross(a.d, b.d);
      if (Math.abs(den) < 0.05) continue;
      const t = cross(sub(b.a, a.a), b.d) / den;
      const q: Pt = [a.a[0] + a.d[0] * t, a.a[1] + a.d[1] * t];
      if ((a.seg && away(a, q) > 1e-6) || (b.seg && away(b, q) > 1e-6)) continue;
      const r = Math.min(a.g, b.g, px(16));
      const d = dist(q, p);
      if (d <= r && d < pd) {
        pd = d;
        pair = { p: q, kind: `${a.kind} + ${b.kind}`, guides: [a, b] };
      }
    }
  if (pair) return pair;
  let best: (Snapped & { n: number }) | null = null;
  if (top.length) {
    const c = top[0]!.c;
    best = { p: project(c, p), kind: c.kind, guides: [c], n: top[0]!.n };
  }
  if (sn.edge.on && o.edge) {
    const e = o.edge(p, px(sn.edge.g));
    if (e) {
      const n = dist(e, p) / px(sn.edge.g);
      if (!best || n < best.n) best = { p: e, kind: 'picture edge', guides: [], n };
    }
  }
  return best ? { p: best.p, kind: best.kind, guides: best.guides } : { p, kind: null, guides: [] };
}

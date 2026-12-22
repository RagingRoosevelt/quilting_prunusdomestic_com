// The FPP drawing (spec 056, prototype I): nodes and straight lines, where nothing splits on its own.
// A node may sit along a line without splitting it (attached there, moving with it); the Split tool
// splits. Patches come from the geometry (applySeamEdit), so the drawing is stored as drawn.
// Coordinates are block units; `fromDrawing`/`toDrawing` convert from/to the block's 0…1 drawing.
import type { Drawing } from '../schema/block';
import type { Pt } from './sew';
import {
  clamp,
  dist,
  dot,
  inPoly,
  lerp,
  meet,
  nearestOn,
  rayHit,
  sides,
  sub,
  unit,
  cross,
  type Seg,
} from './geom';

export interface GLine {
  id: string;
  a: string;
  b: string;
}
export interface Graph {
  nodes: Map<string, Pt>;
  lines: GLine[];
  /** The block's outline (closed polygon, block units). Not part of the drawing. */
  outline: Pt[];
  newId: () => string;
}

export function fromDrawing(
  d: Drawing,
  size: [number, number],
  outline: Pt[],
  newId: () => string,
): Graph {
  const nodes = new Map<string, Pt>(
    d.nodes.map((n) => [n.id, [n.x * size[0], n.y * size[1]] as Pt]),
  );
  const lines = d.segments
    .filter((s) => s.kind === 'line')
    .map((s) => ({ id: s.id, a: s.from, b: s.to }));
  return { nodes, lines, outline, newId };
}
/** Back to a drawing: only nodes with lines (and lone nodes the quilter placed) are kept. */
export function toDrawing(g: Graph, size: [number, number]): Drawing {
  return {
    nodes: [...g.nodes].map(([id, p]) => ({ id, x: p[0] / size[0], y: p[1] / size[1] })),
    segments: g.lines.map((l) => ({ id: l.id, kind: 'line' as const, from: l.a, to: l.b })),
  };
}

export const P = (g: Graph, id: string): Pt => g.nodes.get(id)!;
export const segOf = (g: Graph, l: GLine): Seg => [P(g, l.a), P(g, l.b)];
export const segs = (g: Graph): Seg[] => g.lines.map((l) => segOf(g, l));
/** Lines and the outline's sides. */
export const allSegs = (g: Graph): Seg[] => [...sides(g.outline), ...segs(g)];
export const attached = (g: Graph, n: string) => g.lines.filter((l) => l.a === n || l.b === n);
export const other = (l: GLine, n: string) => (l.a === n ? l.b : l.a);

export function newNode(g: Graph, p: Pt): string {
  const id = g.newId();
  g.nodes.set(id, [p[0], p[1]]);
  return id;
}
export function link(g: Graph, a: string, b: string): void {
  if (a === b || g.lines.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) return;
  g.lines.push({ id: g.newId(), a, b });
}
export function nodeNear(g: Graph, p: Pt, r: number, skip?: string): string | null {
  let best: string | null = null,
    bd = r;
  for (const [id, q] of g.nodes) {
    if (id === skip) continue;
    const d = dist(p, q);
    if (d <= bd) {
      bd = d;
      best = id;
    }
  }
  return best;
}
export function lineNear(g: Graph, p: Pt, r: number): GLine | null {
  let best: GLine | null = null,
    bd = r;
  for (const l of g.lines) {
    const q = nearestOn([segOf(g, l)], p, bd);
    if (q && dist(q, p) < bd) {
      bd = dist(q, p);
      best = l;
    }
  }
  return best;
}
/** Whether p sits on line l away from its ends. */
export function onLine(g: Graph, l: GLine, p: Pt, r = 1e-6): boolean {
  const s = segOf(g, l);
  return dist(p, s[0]) > r && dist(p, s[1]) > r && !!nearestOn([s], p, r);
}
/** Lines node n sits on without being one of their ends (attached there, not split). */
export const hostsOf = (g: Graph, n: string) =>
  g.lines.filter((l) => l.a !== n && l.b !== n && onLine(g, l, P(g, n)));
/** The outline side a point lies on, or -1. */
export function outlineSide(g: Graph, p: Pt): number {
  return sides(g.outline).findIndex((s) => !!nearestOn([s], p, 1e-6));
}
/** Whether a node lies on the outline or along a line (so its end is joined to something). */
export const isJoined = (g: Graph, n: string) =>
  outlineSide(g, P(g, n)) >= 0 || hostsOf(g, n).length > 0;
/** Nodes with one line whose end isn't on anything. */
export const looseEnds = (g: Graph) =>
  [...g.nodes.keys()].filter((n) => attached(g, n).length === 1 && !isJoined(g, n));

/**
 * Nodes a hair off a line or the block's edge (within `near`, not on it, not near its ends), each
 * with the point on it: they read as touching but aren't, so seams look bent or crossed.
 */
export function nearMisses(g: Graph, near: number): { id: string; to: Pt }[] {
  const out: { id: string; to: Pt }[] = [];
  const cands: { s: Seg; ends: string[] }[] = [
    ...sides(g.outline).map((s) => ({ s, ends: [] })),
    ...g.lines.map((l) => ({ s: segOf(g, l), ends: [l.a, l.b] })),
  ];
  for (const [id, p] of g.nodes) {
    if (isJoined(g, id)) continue;
    for (const { s, ends } of cands) {
      if (ends.includes(id) || dist(p, s[0]) <= near || dist(p, s[1]) <= near) continue;
      const q = nearestOn([s], p, near);
      if (!q || dist(q, p) <= 1e-6 || dist(q, s[0]) <= near || dist(q, s[1]) <= near) continue;
      out.push({ id, to: q });
      break;
    }
  }
  return out;
}

/** A node at p: the one there, or a new one. Nothing is split: a node on a line just sits on it. */
export function place(g: Graph, p: Pt): string {
  return nodeNear(g, p, 1e-6) ?? newNode(g, p);
}

/**
 * A seam from pa to pb. It splits nothing: it crosses lines, and its ends sit on lines, as drawn.
 * Stretches along a line already there are left out, so lines never overlap. False if nothing new.
 */
export function addSeam(g: Graph, pa: Pt, pb: Pt): boolean {
  if (dist(pa, pb) < 1e-6) return false;
  const AB = sub(pb, pa),
    L2 = dot(AB, AB),
    L = Math.sqrt(L2);
  const off = (q: Pt) => Math.abs(cross(AB, sub(q, pa))) / L;
  const tOf = (q: Pt) => dot(sub(q, pa), AB) / L2;
  const covered: [number, number][] = [];
  for (const [c, d] of allSegs(g)) {
    if (off(c) > 1e-6 || off(d) > 1e-6) continue;
    const [t0, t1] = [tOf(c), tOf(d)].sort((x, y) => x - y) as [number, number];
    if (Math.min(1, t1) - Math.max(0, t0) > 1e-7) covered.push([Math.max(0, t0), Math.min(1, t1)]);
  }
  covered.sort((x, y) => x[0] - y[0]);
  const pieces: [number, number][] = [];
  let t = 0;
  for (const [a, b] of covered) {
    if (a > t + 1e-7) pieces.push([t, a]);
    t = Math.max(t, b);
  }
  if (t < 1 - 1e-7) pieces.push([t, 1]);
  let added = false;
  for (const [t0, t1] of pieces) {
    const na = place(g, lerp(pa, pb, t0)),
      nb = place(g, lerp(pa, pb, t1));
    if (na !== nb) {
      const before = g.lines.length;
      link(g, na, nb);
      added ||= g.lines.length > before;
    }
  }
  return added;
}

/** Each end of a-b that isn't on a line or the outline runs on, straight, until it meets one. */
export function runOn(g: Graph, a: Pt, b: Pt): [Pt, Pt] {
  const all = allSegs(g);
  const run = (e: Pt, from: Pt) => (nearestOn(all, e, 1e-6) ? e : (rayHit(e, from, all) ?? e));
  return [run(a, b), run(b, a)];
}

/** Split line l at node n (n sits on it). */
export function splitWith(g: Graph, l: GLine, n: string): void {
  g.lines = g.lines.filter((x) => x !== l);
  link(g, l.a, n);
  link(g, n, l.b);
}
/** The Split tool on a node: every line it sits on is split there. Returns how many. */
export function splitAt(g: Graph, n: string): number {
  const hs = hostsOf(g, n);
  for (const l of hs) splitWith(g, l, n);
  return hs.length;
}
/** The Split tool on a line: a node at p (or the one there) splits it. Null if p is an end. */
export function splitLine(g: Graph, l: GLine, p: Pt): string | null {
  const ex = nodeNear(g, p, 1e-6);
  if (ex && (l.a === ex || l.b === ex)) return null;
  const n = ex ?? newNode(g, p);
  splitWith(g, l, n);
  return n;
}

/** A node left with no lines goes (after its lines were deleted). */
function tidyNode(g: Graph, n: string): void {
  if (g.nodes.has(n) && !attached(g, n).length) g.nodes.delete(n);
}
export function deleteLine(g: Graph, l: GLine): void {
  g.lines = g.lines.filter((x) => x !== l);
  tidyNode(g, l.a);
  tidyNode(g, l.b);
}
/** Delete a node and its lines; a split or bend between two lines closes up into one straight line. */
export function deleteNode(g: Graph, n: string): void {
  const ls = attached(g, n);
  const ends = ls.map((l) => other(l, n));
  const onOutline = outlineSide(g, P(g, n)) >= 0;
  g.lines = g.lines.filter((l) => !ls.includes(l));
  g.nodes.delete(n);
  if (ls.length === 2 && !onOutline) addSeam(g, P(g, ends[0]!), P(g, ends[1]!));
  for (const e of ends) tidyNode(g, e);
}
/** Node n joins node t (the lines at n go to t). */
export function mergeInto(g: Graph, n: string, t: string): void {
  for (const l of g.lines) {
    if (l.a === n) l.a = t;
    if (l.b === n) l.b = t;
  }
  const seen = new Set<string>();
  g.lines = g.lines.filter((l) => {
    const k = l.a < l.b ? `${l.a}|${l.b}` : `${l.b}|${l.a}`;
    if (l.a === l.b || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  g.nodes.delete(n);
}

/**
 * Where node n may go: on the outline it slides along its side; elsewhere it stays inside the block
 * (a point outside goes to the nearest point of the outline).
 */
export function constrain(g: Graph, n: string, p: Pt): Pt {
  const s = sides(g.outline);
  const side = outlineSide(g, P(g, n));
  if (side >= 0) {
    const [a, b] = s[side]!;
    const ab = sub(b, a);
    return lerp(a, b, clamp(dot(sub(p, a), ab) / dot(ab, ab), 0, 1));
  }
  return inPoly(g.outline, p) ? p : (nearestOn(s, p, Infinity) ?? p);
}

export interface Rider {
  id: string;
  a: string;
  b: string;
  t: number;
}
/**
 * Nodes that ride on the lines that move with node n (sitting along them, not split), each kept at
 * its place along its line; then the ones riding on theirs.
 */
export function ridersOf(g: Graph, n: string): Rider[] {
  const out: Rider[] = [],
    seen = new Set([n]),
    queue = [n];
  while (queue.length) {
    const m = queue.shift()!;
    for (const l of attached(g, m)) {
      const [a, b] = segOf(g, l),
        ab = sub(b, a);
      for (const [id, q] of g.nodes) {
        if (seen.has(id) || !onLine(g, l, q)) continue;
        out.push({ id, a: l.a, b: l.b, t: dot(sub(q, a), ab) / dot(ab, ab) });
        seen.add(id);
        queue.push(id);
      }
    }
  }
  return out;
}

export interface NodeDrag {
  n: string;
  /** The line it sits on (it slides along it), by its ends. */
  host: { a: string; b: string } | null;
  riders: Rider[];
  /** Nodes (and their lines) left out of snapping while it moves. */
  skip: Set<string>;
  /** The other ends of its lines (for angle snapping). */
  froms: Pt[];
}
export function startDrag(g: Graph, n: string): NodeDrag {
  const host = hostsOf(g, n)[0];
  const riders = ridersOf(g, n);
  return {
    n,
    host: host ? { a: host.a, b: host.b } : null,
    riders,
    skip: new Set([n, ...riders.map((r) => r.id)]),
    froms: attached(g, n).map((l) => P(g, other(l, n))),
  };
}
/**
 * Move the dragged node towards p (already snapped). Along its host it slides, unless the pointer is
 * `pull` or more away from the host line, which lets it go. Riders follow. Returns whether it let go.
 */
export function dragTo(g: Graph, d: NodeDrag, p: Pt, pointer: Pt, pull: number): boolean {
  let q = p;
  let letGo = false;
  if (d.host && g.nodes.has(d.host.a) && g.nodes.has(d.host.b)) {
    const a = P(g, d.host.a),
      b = P(g, d.host.b),
      ab = sub(b, a);
    const u = unit(ab);
    if (u && Math.abs(cross(u, sub(pointer, a))) > pull) {
      d.host = null;
      letGo = true;
    } else q = lerp(a, b, clamp(dot(sub(q, a), ab) / dot(ab, ab), 0.01, 0.99));
  }
  g.nodes.set(d.n, constrain(g, d.n, q));
  for (const r of d.riders)
    if (g.nodes.has(r.a) && g.nodes.has(r.b)) g.nodes.set(r.id, lerp(P(g, r.a), P(g, r.b), r.t));
  return letGo;
}
/** After a drag: dropped on another node, the two join. */
export function dropNode(g: Graph, n: string): void {
  const t = nodeNear(g, P(g, n), 1e-6, n);
  if (t) mergeInto(g, n, t);
}

/** Crossings between lines (not at a node or a shared end): for the crossing check. */
export function lineCrossings(g: Graph): Pt[] {
  const s = segs(g);
  const out: Pt[] = [];
  for (let i = 0; i < s.length; i++)
    for (let j = i + 1; j < s.length; j++) {
      const m = meet(s[i]![0], s[i]![1], s[j]![0], s[j]![1]);
      if (m && m[0] > 1e-6 && m[0] < 1 - 1e-6 && m[1] > 1e-6 && m[1] < 1 - 1e-6)
        out.push(lerp(s[i]![0], s[i]![1], m[0]));
    }
  return out;
}

/** The angle between two directions, degrees (0…180). */
const angleDeg = (u: Pt, v: Pt) =>
  (Math.acos(clamp(dot(u, v) / (Math.hypot(...u) * Math.hypot(...v)), -1, 1)) * 180) / Math.PI;

/**
 * Straighten a nearly straight line through node `n` (its lines bend there by less than `maxDeg`):
 * follow the line each way while it carries on within `maxDeg`, then put every node between its two
 * ends onto the straight line between them (nodes riding on the moved lines follow). False when no
 * pair of lines at `n` is that nearly straight.
 */
export function straightenAt(g: Graph, n: string, maxDeg = 5): boolean {
  const dir = (a: string, b: string) => sub(P(g, b), P(g, a));
  /** The line carrying on from `prev` through `at`, if one bends less than `maxDeg`. */
  const next = (prev: string, at: string): string | null => {
    let best: string | null = null,
      bend = maxDeg;
    for (const l of attached(g, at)) {
      const o = other(l, at);
      if (o === prev) continue;
      const b = angleDeg(dir(prev, at), dir(at, o));
      if (b < bend) [best, bend] = [o, b];
    }
    return best;
  };
  const ns = attached(g, n).map((l) => other(l, n));
  let pair: [string, string] | null = null,
    bend = maxDeg;
  for (const a of ns)
    for (const b of ns) {
      if (a >= b) continue;
      const d = angleDeg(dir(a, n), dir(n, b));
      if (d > 1e-9 && d < bend) [pair, bend] = [[a, b], d];
    }
  if (!pair) return false;
  // Walk out each way to the line's ends.
  const walk = (from: string, to: string): string[] => {
    const out = [to];
    let [p, c] = [from, to];
    for (let k = 0; k < 64; k++) {
      const nx = next(p, c);
      if (!nx || out.includes(nx) || nx === n) break;
      out.push(nx);
      [p, c] = [c, nx];
    }
    return out;
  };
  const left = walk(n, pair[0]),
    right = walk(n, pair[1]);
  const ends = [left.at(-1)!, right.at(-1)!];
  moveOnto(
    g,
    [...left.slice(0, -1), n, ...right.slice(0, -1)],
    P(g, ends[0]!),
    P(g, ends[1]!),
    new Set([...left, n, ...right]),
  );
  return true;
}

/**
 * Move nodes onto the straight line a–b, each sliding along another line through it (the longest,
 * counting where it carries on dead straight; not one to a node in `skip`) to where it meets a–b,
 * so that line stays as it was; with none, to the nearest point. Nodes riding on the moved lines
 * follow.
 */
function moveOnto(g: Graph, ids: string[], a: Pt, b: Pt, skip: Set<string>): void {
  const ab = sub(b, a);
  const dir = (x: string, y: string) => sub(P(g, y), P(g, x));
  const run = (from: string, to: string) => {
    let len = dist(P(g, from), P(g, to));
    let [pv, c] = [from, to];
    for (let k = 0; k < 64; k++) {
      const nx = attached(g, c)
        .map((l) => other(l, c))
        .find((o) => o !== pv && angleDeg(dir(pv, c), dir(c, o)) < 0.05);
      if (!nx) break;
      len += dist(P(g, c), P(g, nx));
      [pv, c] = [c, nx];
    }
    return len;
  };
  const targets = new Map<string, Pt>();
  for (const id of ids) {
    const p = P(g, id);
    let q = lerp(a, b, dot(sub(p, a), ab) / dot(ab, ab));
    const along = attached(g, id)
      .map((l) => other(l, id))
      .filter((o) => !skip.has(o))
      .sort((x, y) => run(id, y) - run(id, x));
    for (const o of along) {
      const d = sub(P(g, o), p);
      const den = cross(ab, d);
      if (Math.abs(den) < 1e-12) continue;
      const t = cross(sub(a, p), ab) / -den;
      const hit: Pt = [p[0] + d[0] * t, p[1] + d[1] * t];
      if (dist(hit, p) < dist(q, p) * 4 + 1e-9) q = hit;
      break;
    }
    targets.set(id, q);
  }
  // Riders found before anything moves; then all move at once, and riders follow their lines (a
  // few passes, as a rider's line may hang on another rider).
  const riders = new Map<string, Rider>();
  for (const id of targets.keys())
    for (const r of ridersOf(g, id))
      if (!targets.has(r.id) && !riders.has(r.id)) riders.set(r.id, r);
  for (const [id, q] of targets) g.nodes.set(id, q);
  for (let pass = 0; pass < 4; pass++)
    for (const r of riders.values())
      if (g.nodes.has(r.a) && g.nodes.has(r.b)) g.nodes.set(r.id, lerp(P(g, r.a), P(g, r.b), r.t));
}

/**
 * Join two lines into one straight line (the Straighten tool): the lines from `l1` to `l2`, following
 * the line through each node where it carries on straightest (turning 10 degrees at most), become
 * one line between their outer ends. Nodes between, and
 * nodes sitting along those lines, keep their other lines and sit along the new one (each slid
 * onto it along a line through it, as `moveOnto`); a node left with no lines goes. False when `l2`
 * isn't along the line from `l1` that way, or their outer ends are one node.
 */
export function joinLines(g: Graph, l1: GLine, l2: GLine): boolean {
  if (l1 === l2) return false;
  // Along the line from l1 each way, carrying on through each node by the straightest line (no
  // sharper than 10 degrees), until l2: only lines in line with each other are joined.
  let path: GLine[] | null = null;
  let vias: string[] = [];
  for (const start of [l1.a, l1.b]) {
    const ls = [l1],
      ns: string[] = [];
    let [l, at] = [l1, start];
    for (let k = 0; k < 256 && !path; k++) {
      const from = other(l, at);
      let best: GLine | null = null,
        bend = 10;
      for (const m of attached(g, at)) {
        if (m === l) continue;
        const b = angleDeg(sub(P(g, at), P(g, from)), sub(P(g, other(m, at)), P(g, at)));
        if (b < bend) [best, bend] = [m, b];
      }
      if (!best || ls.includes(best)) break;
      ls.push(best);
      ns.push(at);
      if (best === l2) [path, vias] = [ls, ns];
      [l, at] = [best, other(best, at)];
    }
    if (path) break;
  }
  if (!path) return false;
  const e1 = other(l1, vias[0]!),
    e2 = other(l2, vias.at(-1)!);
  if (e1 === e2) return false;
  const lines = new Set(path);
  // Nodes sitting along the joined lines (not their ends).
  const on = [...g.nodes.keys()].filter(
    (id) =>
      !vias.includes(id) &&
      id !== e1 &&
      id !== e2 &&
      path.some((l) => l.a !== id && l.b !== id && onLine(g, l, P(g, id))),
  );
  moveOnto(g, [...vias, ...on], P(g, e1), P(g, e2), new Set([e1, e2, ...vias]));
  g.lines = g.lines.filter((l) => !lines.has(l));
  g.lines.push({ id: g.newId(), a: e1, b: e2 });
  for (const v of vias) if (!attached(g, v).length) g.nodes.delete(v);
  return true;
}

/**
 * Where two lines meet at a slight bend (almost straight): at a node, two of its lines turned less
 * than `maxDeg` from straight on, yet with the node more than `tol` off the line between their far
 * ends (closer than that counts as straight). Each with the node, its two lines and the bend
 * (degrees).
 */
export function slightBends(
  g: Graph,
  tol: number,
  maxDeg = 5,
): { n: string; lines: [GLine, GLine]; bend: number }[] {
  const out: { n: string; lines: [GLine, GLine]; bend: number }[] = [];
  for (const n of g.nodes.keys()) {
    const ls = attached(g, n);
    const p = P(g, n);
    for (let i = 0; i < ls.length; i++)
      for (let j = i + 1; j < ls.length; j++) {
        const a = P(g, other(ls[i]!, n)),
          b = P(g, other(ls[j]!, n));
        const bend = angleDeg(sub(p, a), sub(b, p));
        const ab = sub(b, a);
        const off = Math.abs(cross(ab, sub(p, a))) / Math.hypot(...ab);
        if (bend < maxDeg && off > tol) out.push({ n, lines: [ls[i]!, ls[j]!], bend });
      }
  }
  return out;
}

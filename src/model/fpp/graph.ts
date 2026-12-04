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

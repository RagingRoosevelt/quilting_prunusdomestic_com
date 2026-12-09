// Leake, Bernstein, Davis and Agrawala, "A Mathematical Foundation for Foundation Paper Pieceable
// Quilts" (SIGGRAPH 2021), from prototype I's fpp-hyper.js (written from the paper): a design is
// paper pieceable iff its dual hypergraph (faces as nodes, maximal seams as hyperedges) is acyclic;
// plucking leaf hyperedges gives the sewing order in reverse.
import type { FppShape, PatchPoly, Pt } from './sew';

const key = (p: Pt) => `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`;
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];

interface FaceEdge {
  e: string;
  a: Pt;
  b: Pt;
}
export interface Mesh {
  faces: PatchPoly[];
  faceEdges: Map<string, FaceEdge[]>;
  edgeFaces: Map<string, string[]>;
  edgePts: Map<string, [Pt, Pt]>;
  interior(e: string): boolean;
  boundaryVerts: Set<string>;
}

/** The planar mesh of these patches: each face's edges split at every vertex lying on them. */
export function mesh(block: FppShape, ids: string[]): Mesh {
  const want = new Set(ids);
  const faces = block.patches.filter((p) => want.has(p.id));
  const verts = new Map<string, Pt>();
  for (const f of faces) for (const p of f.poly) verts.set(key(p), p);
  const onSeg = (a: Pt, b: Pt, p: Pt) => {
    const u = sub(b, a),
      w = sub(p, a);
    const L2 = dot(u, u);
    if (Math.abs(cross(u, w)) / Math.sqrt(L2) > 1e-6) return null;
    const t = dot(u, w) / L2;
    return t > 1e-9 && t < 1 - 1e-9 ? t : null;
  };
  const faceEdges = new Map<string, FaceEdge[]>();
  const edgeFaces = new Map<string, string[]>();
  const edgePts = new Map<string, [Pt, Pt]>();
  for (const f of faces) {
    const out: FaceEdge[] = [];
    f.poly.forEach((a, i) => {
      const b = f.poly[(i + 1) % f.poly.length]!;
      const mids = [...verts.values()]
        .map((p) => [onSeg(a, b, p), p] as const)
        .filter((x): x is readonly [number, Pt] => x[0] !== null)
        .sort((x, y) => x[0] - y[0])
        .map(([, p]) => p);
      const chain = [a, ...mids, b];
      for (let k = 0; k + 1 < chain.length; k++) {
        const ka = key(chain[k]!),
          kb = key(chain[k + 1]!);
        if (ka === kb) continue;
        const e = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        out.push({ e, a: chain[k]!, b: chain[k + 1]! });
        const list = edgeFaces.get(e) ?? [];
        list.push(f.id);
        edgeFaces.set(e, list);
        edgePts.set(e, [chain[k]!, chain[k + 1]!]);
      }
    });
    faceEdges.set(f.id, out);
  }
  const interior = (e: string) => edgeFaces.get(e)?.length === 2;
  const boundaryVerts = new Set<string>();
  for (const [e, fs] of edgeFaces)
    if (fs.length === 1) for (const v of e.split('|')) boundaryVerts.add(v);
  return { faces, faceEdges, edgeFaces, edgePts, interior, boundaryVerts };
}

/**
 * Each face's seams (runs of collinear interior edges meeting at interior vertices), then the
 * maximal ones. Overlapping maximal seams (an edge in two) mean the design isn't paper pieceable.
 */
export function seams(m: Mesh): { maximal: string[][]; overlapping: string[][] } {
  const all: string[][] = [];
  for (const [, list] of m.faceEdges) {
    const n = list.length;
    const joinsPrev = (i: number) => {
      const p = list[(i - 1 + n) % n]!,
        c = list[i]!;
      if (!m.interior(p.e) || !m.interior(c.e)) return false;
      if (m.boundaryVerts.has(key(c.a))) return false;
      const u = sub(p.b, p.a),
        v = sub(c.b, c.a);
      return Math.abs(cross(u, v)) < 1e-9 * Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) + 1e-12;
    };
    let s = list.findIndex((_, i) => !joinsPrev(i));
    if (s < 0) s = 0;
    let run: string[] | null = null;
    for (let j = 0; j < n; j++) {
      const i = (s + j) % n;
      if (!m.interior(list[i]!.e)) {
        if (run) all.push(run);
        run = null;
        continue;
      }
      if (run && joinsPrev(i)) run.push(list[i]!.e);
      else {
        if (run) all.push(run);
        run = [list[i]!.e];
      }
    }
    if (run) all.push(run);
  }
  const uniq = new Map(all.map((r) => [r.slice().sort().join(' '), r]));
  const sorted = [...uniq.values()].sort((a, b) => b.length - a.length);
  const maximal: string[][] = [];
  for (const r of sorted) if (!maximal.some((k) => r.every((e) => k.includes(e)))) maximal.push(r);
  const count = new Map<string, number>();
  for (const r of maximal) for (const e of r) count.set(e, (count.get(e) ?? 0) + 1);
  const overlapping = maximal.filter((r) => r.some((e) => (count.get(e) ?? 0) > 1));
  return { maximal, overlapping };
}

export interface Hyperedge {
  i: number;
  edges: string[];
  nodes: string[];
}
/** The dual hypergraph: a hyperedge per maximal seam, of the faces along it. */
export function hypergraph(m: Mesh, maximal: string[][]): Hyperedge[] {
  return maximal.map((edges, i) => ({
    i,
    edges,
    nodes: [...new Set(edges.flatMap((e) => m.edgeFaces.get(e) ?? []))],
  }));
}
/** Leaf hyperedges: those with a node in no other hyperedge. */
export function leaves(H: Hyperedge[]): { r: Hyperedge; node: string }[] {
  const out: { r: Hyperedge; node: string }[] = [];
  for (const r of H) {
    const only = r.nodes.filter((n) => !H.some((q) => q !== r && q.nodes.includes(n)));
    if (only.length) out.push({ r, node: only[0]! });
  }
  return out;
}
const without = (H: Hyperedge[], r: Hyperedge, node: string) =>
  H.filter((q) => q !== r).map((q) => ({ ...q, nodes: q.nodes.filter((n) => n !== node) }));

export interface Pluck {
  ok: boolean;
  steps: { seam: number; face: string }[];
  order: string[] | null;
  stuck: Hyperedge[];
}
/** Pluck leaves until one binary hyperedge is left; the sewing order is the plucks reversed. */
export function pluck(
  H0: Hyperedge[],
  faces: string[],
  pick = (ls: { r: Hyperedge; node: string }[]) => ls[0]!,
): Pluck {
  let H = H0.slice();
  const steps: Pluck['steps'] = [];
  if (faces.length === 1) return { ok: true, steps, order: faces.slice(), stuck: [] };
  while (H.length > 1 || (H.length === 1 && H[0]!.nodes.length > 2)) {
    const ls = leaves(H);
    if (!ls.length) return { ok: false, steps, order: null, stuck: H };
    const { r, node } = pick(ls);
    steps.push({ seam: r.i, face: node });
    H = without(H, r, node);
  }
  if (!H.length) return { ok: false, steps, order: null, stuck: [] };
  return {
    ok: true,
    steps,
    order: [...H[0]!.nodes, ...steps.map((s) => s.face).reverse()],
    stuck: [],
  };
}

/**
 * How many sewing orders. Past `budget` memoised states it stops and returns -1 (too many to
 * count): the count can outgrow memory on a design with many patches.
 */
export function countOrders(H0: Hyperedge[], faces: string[], budget = 20000): number {
  if (faces.length === 1) return 1;
  const memo = new Map<string, number>();
  let over = false;
  function go(H: Hyperedge[]): number {
    if (over) return 0;
    if (H.length === 1 && H[0]!.nodes.length === 2) return 2;
    const k = H.map((r) => `${r.i}:${r.nodes.slice().sort().join(',')}`)
      .sort()
      .join(';');
    const m = memo.get(k);
    if (m !== undefined) return m;
    if (memo.size >= budget) {
      over = true;
      return 0;
    }
    let n = 0;
    for (const { r, node } of leaves(H)) {
      n += go(without(H, r, node));
      if (n > 1e9 || over) break;
    }
    memo.set(k, n);
    return n;
  }
  const n = go(H0);
  return over ? -1 : n;
}
/** "12 sewing orders", or "too many sewing orders to count". */
export const ordersText = (n: number) =>
  n < 0
    ? 'too many sewing orders to count'
    : `${n.toLocaleString()} sewing order${n === 1 ? '' : 's'}`;

export interface Analysis {
  m: Mesh;
  maximal: string[][];
  ok: boolean;
  why?: 'overlap' | 'cycle';
  /** Seams that stop it being pieced. */
  red: string[][];
  order: string[] | null;
  count: number;
}
/** The whole check for one section (patch ids). */
export function analyze(block: FppShape, ids: string[]): Analysis {
  const m = mesh(block, ids);
  const { maximal, overlapping } = seams(m);
  const H = hypergraph(m, maximal);
  if (overlapping.length)
    return { m, maximal, ok: false, why: 'overlap', red: overlapping, order: null, count: 0 };
  const p = pluck(H, ids);
  if (!p.ok)
    return {
      m,
      maximal,
      ok: false,
      why: 'cycle',
      red: p.stuck.map((r) => r.edges),
      order: null,
      count: 0,
    };
  return { m, maximal, ok: true, order: p.order, red: [], count: countOrders(H, ids) };
}
